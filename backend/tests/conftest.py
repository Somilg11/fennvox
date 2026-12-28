from types import SimpleNamespace

import numpy as np
import pytest
import pytest_asyncio
from fennvox.config import Settings
from fennvox.engine import Session
from fennvox.store import Store

ORIGIN = {"origin": "http://localhost:3000"}
PASSWORD = "test-password"


HELLO = {"type": "hello", "name": "Ravi", "phone": "9876543210"}


def email(company):
    return f"admin@{company.lower().replace(' ', '-')}.example"


def sign_up(client, company="Acme Steel"):
    """Create a company, stay signed in as its admin and return its ID."""
    body = {"company": company, "name": "Asha", "email": email(company), "password": PASSWORD}
    response = client.post("/api/sign-up", json=body, headers=ORIGIN)
    assert response.status_code == 200, response.text
    return response.json()["company"]["id"]


@pytest.fixture(autouse=True)
def known_settings(monkeypatch):
    """Never depend on the developer's own configuration."""
    from fennvox import app

    monkeypatch.setenv("FENNVOX_SILENCE_MS", "640")
    monkeypatch.setattr(app.settings, "silence_ms", 640)
    monkeypatch.setattr(app.settings, "calls_per_visitor", 5)
    monkeypatch.setattr(app.settings, "allow_signup", True)
    monkeypatch.setattr(app.settings, "developer_mode", True)
    monkeypatch.setattr(app.settings, "demo_mode", False)
    monkeypatch.setattr(app, "visitor_limit", app.VisitorLimit())
    monkeypatch.setattr(app, "limiter", app.Limiter())
    monkeypatch.setattr(app.settings, "origin", ORIGIN["origin"])


@pytest_asyncio.fixture
async def store(tmp_path):
    db = Store(str(tmp_path / "test.sqlite3"))
    await db.initialize()
    return await db.add_company("Acme Steel", "hash")


class FakeModels:
    vad = None

    async def probability(self, state, frame):
        return float(np.max(frame) > 0.1)

    async def transcribe(self, audio):
        return "Conveyor 04 is grinding. High urgency."

    async def synthesize(self, text):
        return bytes(320), 16000


class FakeProvider:
    def __init__(self):
        self.calls = []

    async def decide(self, history, usage):
        self.calls.append(list(history))
        usage({"input": 10, "output": 5})
        return {"name": "ask", "arguments": {"field": "urgency"}}, {}


@pytest.fixture
def models():
    return FakeModels()


@pytest.fixture
def provider():
    return FakeProvider()


@pytest.fixture
def factory(store, models, provider):
    def make():
        events = []

        async def send(event):
            events.append(event)

        session = Session(Settings(), store, models, provider, send)
        return SimpleNamespace(session=session, events=events)

    return make
