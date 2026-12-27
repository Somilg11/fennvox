import sqlite3
import stat
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient
from fennvox import app as module
from fennvox.http_guard import MAX_BODY_BYTES
from fennvox.store import Store

ORIGIN = {"origin": "http://localhost:3000"}


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(module, "store", Store(str(tmp_path / "guard.sqlite3")))
    monkeypatch.setattr(module.models, "load", lambda: None)
    monkeypatch.setattr(module.provider, "client", SimpleNamespace(close=AsyncMock()))
    monkeypatch.setattr(module, "active", set())
    with TestClient(module.app) as value:
        value.post("/api/bootstrap", headers=ORIGIN)
        yield value


def test_responses_are_private_and_schema_is_not_published(client):
    response = client.get("/api/health", headers=ORIGIN)
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert client.get("/openapi.json").status_code == 404


def test_unhandled_error_is_readable_by_the_frontend_and_hides_details(client, monkeypatch):
    monkeypatch.setattr(
        module.store, "operations_report", AsyncMock(side_effect=RuntimeError("secret path"))
    )
    response = client.get("/api/operations", headers=ORIGIN)
    assert response.status_code == 500
    assert response.json() == {"detail": "Internal server error"}
    assert response.headers["access-control-allow-origin"] == ORIGIN["origin"]


def test_oversized_bodies_are_rejected_with_and_without_a_declared_length(client):
    big = b"x" * (MAX_BODY_BYTES + 1)
    assert client.post("/api/agent-assets", content=big, headers=ORIGIN).status_code == 413
    chunked = client.post("/api/agent-assets", content=iter([big]), headers=ORIGIN)
    assert chunked.status_code == 413


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("PATCH", "/api/permissions"),
        ("POST", "/api/agent-assets"),
        ("POST", "/api/agent-assets/generate"),
        ("PATCH", "/api/agent-assets/any"),
        ("DELETE", "/api/agent-assets/any"),
    ],
)
def test_every_mutation_requires_the_exact_origin(client, method, path):
    for headers in ({}, {"origin": "https://evil.example"}):
        assert client.request(method, path, json={}, headers=headers).status_code == 403


def test_non_ascii_cookie_is_unauthorized_not_a_crash(client):
    client.cookies.clear()
    response = client.get("/api/health", headers={"cookie": b"fennvox_access=\xc3\xa9"})
    assert response.status_code == 401


def test_failed_session_setup_reports_an_error_and_releases_its_slot(client, monkeypatch):
    monkeypatch.setattr(module.models, "ready", True)
    monkeypatch.setattr(module.provider, "configured", True)
    monkeypatch.setattr(
        module.store, "agent_asset", AsyncMock(side_effect=sqlite3.OperationalError("locked"))
    )
    with client.websocket_connect("/ws", headers=ORIGIN) as ws:
        assert ws.receive_json()["type"] == "error"
        assert ws.receive()["code"] == 1011
    assert not module.active


def test_session_time_limit_is_explained_before_closing(client, monkeypatch):
    monkeypatch.setattr(module.models, "ready", True)
    monkeypatch.setattr(module.provider, "configured", True)
    monkeypatch.setattr(module.settings, "session_seconds", 0.05)
    monkeypatch.setattr(module.settings, "provider", "sarvam")
    with client.websocket_connect("/ws?language=en-IN", headers=ORIGIN) as ws:
        event = ws.receive_json()
        while event["type"] != "error":
            event = ws.receive_json()
        assert "limit" in event["message"]
        assert ws.receive()["code"] == 1000
    assert not module.active


async def test_database_is_readable_only_by_its_owner(tmp_path):
    path = tmp_path / "private.sqlite3"
    await Store(str(path)).initialize()
    assert stat.S_IMODE(path.stat().st_mode) == 0o600
