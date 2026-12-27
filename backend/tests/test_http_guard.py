import sqlite3
import stat
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from conftest import HELLO, ORIGIN, sign_up
from fastapi.testclient import TestClient
from fennvox import app as module
from fennvox.company import Company
from fennvox.http_guard import MAX_BODY_BYTES
from fennvox.store import Store


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(module, "store", Store(str(tmp_path / "guard.sqlite3")))
    monkeypatch.setattr(module.models, "load", lambda: None)
    monkeypatch.setattr(module.provider, "client", SimpleNamespace(close=AsyncMock()))
    monkeypatch.setattr(module, "active", set())
    with TestClient(module.app) as value:
        value.company = sign_up(value)
        yield value


def test_responses_are_private_and_schema_is_not_published(client):
    response = client.get("/api/health", headers=ORIGIN)
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert client.get("/openapi.json").status_code == 404


def test_unhandled_error_is_readable_by_the_frontend_and_hides_details(client, monkeypatch):
    monkeypatch.setattr(Company, "ticket_board", AsyncMock(side_effect=RuntimeError("secret path")))
    response = client.get("/api/board", headers=ORIGIN)
    assert response.status_code == 500
    assert response.json() == {"detail": "Internal server error"}
    assert response.headers["access-control-allow-origin"] == ORIGIN["origin"]


def test_oversized_bodies_are_rejected_with_and_without_a_declared_length(client):
    big = b"x" * (MAX_BODY_BYTES + 1)
    assert client.post("/api/sign-in", content=big, headers=ORIGIN).status_code == 413
    chunked = client.post("/api/sign-in", content=iter([big]), headers=ORIGIN)
    assert chunked.status_code == 413


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("PATCH", "/api/permissions"),
        ("POST", "/api/sign-in"),
        ("POST", "/api/sign-up"),
        ("POST", "/api/machines"),
        ("PATCH", "/api/company"),
        ("POST", "/api/company/password"),
        ("DELETE", "/api/machines/CV-04"),
        ("POST", "/api/sign-out"),
        ("POST", "/api/tickets/any/done"),
        ("POST", "/api/tickets/any/reopen"),
    ],
)
def test_every_mutation_requires_the_exact_origin(client, method, path):
    for headers in ({}, {"origin": "https://evil.example"}):
        assert client.request(method, path, json={}, headers=headers).status_code == 403


def test_non_ascii_cookie_is_unauthorized_not_a_crash(client):
    client.cookies.clear()
    response = client.get("/api/me", headers={"cookie": b"fennvox_admin=\xc3\xa9"})
    assert response.status_code == 401


def test_failed_session_setup_reports_an_error_and_releases_its_slot(client, monkeypatch):
    monkeypatch.setattr(module.models, "ready", True)
    monkeypatch.setattr(module.provider, "configured", True)
    monkeypatch.setattr(module, "Session", Mock(side_effect=sqlite3.OperationalError("locked")))
    with client.websocket_connect(f"/ws?company={client.company}", headers=ORIGIN) as ws:
        ws.send_json(HELLO)
        assert ws.receive_json()["type"] == "error"
        assert ws.receive()["code"] == 1011
    assert not module.active


def test_session_time_limit_is_explained_before_closing(client, monkeypatch):
    monkeypatch.setattr(module.models, "ready", True)
    monkeypatch.setattr(module.provider, "configured", True)
    monkeypatch.setattr(module.settings, "session_seconds", 0.05)
    monkeypatch.setattr(module.settings, "provider", "sarvam")
    with client.websocket_connect(
        f"/ws?language=en-IN&company={client.company}", headers=ORIGIN
    ) as ws:
        ws.send_json(HELLO)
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
