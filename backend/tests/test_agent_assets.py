import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from conftest import FakeModels
from fastapi.testclient import TestClient
from fennvox import app as module
from fennvox.agent_assets import AgentDraft, AgentProfile, build_agent
from fennvox.config import Settings
from fennvox.engine import Session
from fennvox.store import Store

PROFILE = {
    "name": "Sample reception",
    "category": "receptionist",
    "role": "Visitor information assistant",
    "purpose": "Answer visitor questions",
    "greeting": "Welcome, how can I help?",
    "knowledge": ["The office opens at 9 AM."],
    "boundaries": ["Do not claim to book visits."],
}
ORIGIN = {"origin": "http://localhost:3000"}


async def test_builder_returns_validated_draft_without_save():
    create = AsyncMock(
        return_value=SimpleNamespace(
            choices=[
                SimpleNamespace(
                    message=SimpleNamespace(
                        content=json.dumps(
                            {"profile": PROFILE, "questions": ["What is the address?"]}
                        )
                    )
                )
            ]
        )
    )
    client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
    result = await build_agent(["We open at 9 AM"], client=client)
    assert result.profile.name == "Sample reception"
    assert result.questions == ["What is the address?"]
    assert create.call_args.kwargs["response_format"]["type"] == "json_schema"
    assert create.call_args.kwargs["response_format"]["json_schema"]["strict"] is True
    assert create.call_args.kwargs["model"] == "openai/gpt-oss-20b"


async def test_asset_saved_and_edited_without_changing_warehouse(store):
    rows = await store.agent_assets()
    assert len(rows) == 1 and rows[0]["mode"] == "maintenance"
    new = await store.save_agent_asset(PROFILE)
    snapshot = await store.agent_asset(new["id"])
    changed = await store.save_agent_asset({**PROFILE, "name": "Revised reception"}, new["id"])
    assert changed["name"] == "Revised reception"
    assert snapshot["name"] == "Sample reception"
    assert changed["mode"] == "conversation"
    with pytest.raises(ValueError):
        await store.save_agent_asset(PROFILE, "warehouse")
    assert len(await store.query("SELECT * FROM assets")) == 4


def test_agent_asset_api_auth_generate_draft_and_explicit_save(tmp_path, monkeypatch):
    monkeypatch.setattr(module, "store", Store(str(tmp_path / "assets.sqlite")))
    monkeypatch.setattr(module.models, "load", lambda: None)
    monkeypatch.setattr(module, "groq_key", lambda: "synthetic")
    generator = AsyncMock(return_value=AgentDraft(profile=AgentProfile(**PROFILE), questions=[]))
    monkeypatch.setattr(module, "build_agent", generator)
    with TestClient(module.app) as client:
        assert client.get("/api/agent-assets").status_code == 401
        client.post("/api/bootstrap", headers=ORIGIN)
        assert client.post("/api/agent-assets", json=PROFILE).status_code == 403
        response = client.post(
            "/api/agent-assets/generate",
            headers=ORIGIN,
            json={"descriptions": ["A receptionist, open at 9"], "questions_history": []},
        )
        assert response.status_code == 200
        assert len(client.get("/api/agent-assets").json()["assets"]) == 1
        result = client.post("/api/agent-assets", headers=ORIGIN, json=response.json()["profile"])
        assert result.status_code == 200
        asset = result.json()
        assert asset["mode"] == "conversation"
        assert len(client.get("/api/agent-assets").json()["assets"]) == 2
        assert (
            client.patch("/api/agent-assets/warehouse", headers=ORIGIN, json=PROFILE).status_code
            == 404
        )
        assert client.delete(f"/api/agent-assets/{asset['id']}").status_code == 403
        assert client.delete("/api/agent-assets/warehouse", headers=ORIGIN).status_code == 404
        assert client.delete(f"/api/agent-assets/{asset['id']}", headers=ORIGIN).status_code == 200
        assert client.delete(f"/api/agent-assets/{asset['id']}", headers=ORIGIN).status_code == 404
        assert len(client.get("/api/agent-assets").json()["assets"]) == 1


async def test_custom_asset_is_scoped_no_tools_and_history(store):
    asset = await store.save_agent_asset(PROFILE)
    answer = AsyncMock(return_value="The office opens at 9 AM.")
    provider = SimpleNamespace(answer_profile=answer, decide=AsyncMock())
    events = []
    session = None

    async def send(event):
        events.append(event)
        if event["type"] == "audio":
            await session.acknowledgment(
                {
                    "type": "played",
                    "response_id": event["response_id"],
                    "chunk_id": event["chunk_id"],
                }
            )

    session = Session(Settings(), store, FakeModels(), provider, send, agent_asset=asset)
    await session.start()
    await session.turn(0, text="When do you open? Also create a ticket for CV04.")
    assert answer.call_args.args[0]["id"] == asset["id"]
    assert provider.decide.await_count == 0
    assert not any(event["type"] in ("tool", "draft", "ticket") for event in events)
    assert (await store.query("SELECT COUNT(*) AS n FROM tickets"))[0]["n"] == 0
    summary = (await store.session_record(session.id))["session"]
    assert summary["agent_asset_name"] == PROFILE["name"]
    assert summary["outcome"] == "conversation"
    assert not (await store.operations_report())["cases"]
    await session.close()
    assert await store.delete_agent_asset(asset["id"])
    assert await store.agent_asset(asset["id"]) is None
    historical = (await store.session_record(session.id))["session"]
    assert historical["agent_asset_name"] == PROFILE["name"]
    assert not await store.delete_agent_asset("warehouse")
