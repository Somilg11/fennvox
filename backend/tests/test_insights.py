import pytest
from conftest import HELLO, sign_up
from fastapi.testclient import TestClient
from fennvox import app as module
from fennvox.insights import Insights
from fennvox.store import Store

ORIGIN = {"origin": "http://localhost:3000"}


@pytest.fixture
def store(store):
    return Insights(store.path, store.id, store.name)


DEVELOPER_PATHS = ("engine", "operations", "analytics", "usage")


def test_developer_mode_decides_whether_showcase_views_exist(tmp_path, monkeypatch):
    monkeypatch.setattr(module, "store", Store(str(tmp_path / "mode.sqlite")))
    monkeypatch.setattr(module.models, "load", lambda: None)
    monkeypatch.setattr(module.models, "ready", True)
    monkeypatch.setattr(module.provider, "configured", True)
    with TestClient(module.app) as client:
        assert client.get("/api/engine").status_code == 401
        assert client.get("/api/agent-assets").status_code == 404
        company = sign_up(client)
        for path in DEVELOPER_PATHS:
            assert client.get(f"/api/{path}").status_code == 200, path
        # The playground calls without a phone number and may type.
        with client.websocket_connect(f"/ws?company={company}", headers=ORIGIN) as ws:
            ws.send_json({**HELLO, "phone": ""})
            assert ws.receive_json()["type"] == "ready"
        monkeypatch.setattr(module.settings, "developer_mode", False)
        for path in DEVELOPER_PATHS:
            assert client.get(f"/api/{path}").status_code == 404, path
        with client.websocket_connect(f"/ws?company={company}", headers=ORIGIN) as ws:
            ws.send_json({**HELLO, "phone": ""})
            assert ws.receive_json()["code"] == "caller"


async def test_calls_with_a_removed_custom_agent_stay_readable(store):
    await store.start_call("old", "sarvam", "m", {})
    agent = {"agent_asset_name": "Reception", "agent_asset_mode": "conversation"}
    await store.event("old", "session_metadata", {"language": "en-IN", **agent})
    await store.event("old", "transcript", {"role": "user", "text": "When do you open?"})
    summary = (await store.session_record("old"))["session"]
    assert (summary["agent_asset_name"], summary["outcome"]) == ("Reception", "conversation")
    assert not (await store.operations_report())["cases"]


async def test_developer_views_never_mix_companies(store):
    await store.start_call("one", "sarvam", "m", {"name": "Ravi"})
    await store.event("one", "tool", {"name": "lookup_equipment", "ok": True})
    other = await Store(store.path).add_company("Other", "hash")
    other = Insights(other.path, other.id, other.name)
    assert (await store.analytics())["conversations"] == 1
    assert (await other.analytics())["conversations"] == 0
    assert (await other.analytics())["tool_outcomes"]["success"] == 0
    assert (await other.operations_report())["summary"]["sessions"] == 0


async def test_usage_report_counts_only_own_calls(store):
    from fennvox.metering import TurnMeter

    await store.start_call("one", "groq", "m1", {})
    for session, tokens in (("one", 12), ("someone-else", 99)):
        meter = TurnMeter(session, "groq", "m1", "text")
        meter.metrics["llm_calls"] = 1
        meter.add_usage({"input": tokens, "output": 3})
        await store.record_usage(meter.record())
    report = await store.usage_report(7)
    assert (report["totals"]["turns"], report["totals"]["input_tokens"]) == (1, 12)
    assert len(report["days"]) == 7 and len(report["records"]) == 1
    assert report["daily"][0]["output_tokens"] == 3 and report["coverage_started_at"]
