import asyncio
import contextlib

import pytest
from fastapi.testclient import TestClient
from fennvox import app as module
from fennvox.metering import TurnMeter
from fennvox.store import Store
from fennvox.tools import Tools
from test_engine import drain


def test_meter_unknown_usage_and_session_isolation():
    old = TurnMeter("a", "groq", "model", "text")
    new = TurnMeter("b", "gemini", "other", "text")
    old.metrics["llm_calls"] = 1
    assert old.record()["input_tokens"] is None
    assert new.record()["input_tokens"] == 0
    old.add_usage({"input": 12, "output": 3})
    assert old.record()["input_tokens"] == 12
    assert new.tokens == {"input": 0, "output": 0}


async def test_usage_ledger_idempotency_totals_and_unknown_values(store):
    a = TurnMeter("one", "groq", "m1", "microphone")
    a.metrics = {
        "llm_calls": 1,
        "audio_input_seconds": 3,
        "audio_output_seconds": 2,
        "stt_ms": 11,
        "llm_ms": 20,
        "tts_ms": 30,
        "tool_ms": 2,
    }
    a.add_usage({"input": 12, "output": 3})
    b = TurnMeter("two", "gemini", "m2", "text")
    b.metrics["llm_calls"] = 1
    b.outcome = "interrupted"
    await store.record_usage(a.record())
    await store.record_usage(a.record())
    await store.record_usage(b.record())
    report = await store.usage_report(7)
    assert report["totals"]["turns"] == 2
    assert report["totals"]["input_tokens"] == 12
    assert report["totals"]["unreported_turns"] == 1
    assert report["totals"]["audio_input_seconds"] == 3
    assert len(report["days"]) == 7
    assert len(report["providers"]) == 2
    assert report["daily"][0]["output_tokens"] == 3
    assert report["currency"] is None and not report["pricing_configured"]


async def test_engine_records_completed_turn_and_audio_units(factory, store):
    result = factory()
    await result.session.start()
    await result.session.text("Help with the conveyor")
    await drain(result)
    report = await store.usage_report(30)
    assert report["totals"]["turns"] == 1
    assert report["totals"]["input_tokens"] == 10
    assert report["totals"]["output_tokens"] == 5
    assert report["totals"]["audio_input_seconds"] == 0
    assert report["totals"]["audio_output_seconds"] > 0
    assert report["records"][0]["outcome"] == "completed"
    await result.session.close()


async def test_cancelled_provider_turn_has_unknown_tokens_in_ledger(factory, provider, store):
    entered = asyncio.Event()

    async def slow(*_):
        entered.set()
        await asyncio.Event().wait()

    provider.decide = slow
    result = factory()
    await result.session.start()
    await result.session.text("Conveyor fault")
    old = result.session.task
    await entered.wait()
    await result.session.interrupt()
    with contextlib.suppress(asyncio.CancelledError):
        await old
    report = await store.usage_report(30)
    assert report["records"][0]["outcome"] == "interrupted"
    assert report["records"][0]["input_tokens"] is None
    assert report["totals"]["unreported_turns"] == 1
    await result.session.close()


async def test_disabled_tools_are_rejected_and_policy_persists(store):
    tools = Tools(store, "policy")
    await store.update_permissions({"lookup_equipment": False})
    with pytest.raises(ValueError, match="disabled"):
        await tools.run("lookup_equipment", {"asset_id": "CV-04"})
    await store.initialize()
    assert not await store.tool_allowed("lookup_equipment")
    report = await store.permissions()
    assert report["confirmation_required"] is True
    assert report["audit"][0]["changes"]["lookup_equipment"] == {"before": True, "after": False}
    await store.update_permissions({"lookup_equipment": True, "draft_ticket": False})
    await tools.run("lookup_equipment", {"asset_id": "CV-04"})
    with pytest.raises(ValueError, match="disabled"):
        await tools.run(
            "draft_ticket",
            {"asset_id": "CV-04", "issue": "Conveyor motor grinding", "reported_urgency": "high"},
        )


async def test_creation_checks_policy_inside_transaction_after_confirmation(store):
    tools = Tools(store, "confirmed")
    await tools.run("lookup_equipment", {"asset_id": "CV-04"})
    draft = (
        await tools.run(
            "draft_ticket",
            {"asset_id": "CV-04", "issue": "Conveyor motor grinding", "reported_urgency": "high"},
        )
    )["draft"]
    await tools.presented(draft["id"])
    tools.confirmed = draft["id"]
    await store.update_permissions({"create_ticket": False})
    with pytest.raises(ValueError, match="disabled"):
        await store.create("confirmed", draft["id"], True)
    assert not await store.query("SELECT * FROM tickets")


def test_private_usage_and_policy_api_validation(tmp_path, monkeypatch):
    monkeypatch.setattr(module, "store", Store(str(tmp_path / "control.sqlite3")))
    monkeypatch.setattr(module.models, "load", lambda: None)
    with TestClient(module.app) as client:
        assert client.get("/api/usage").status_code == 401
        assert client.get("/api/permissions").status_code == 401
        headers = {"origin": "http://localhost:3000"}
        client.post("/api/bootstrap", headers=headers)
        assert client.get("/api/usage?days=7").json()["period_days"] == 7
        assert client.get("/api/usage?days=91").status_code == 422
        assert (
            client.patch("/api/permissions", json={"rules": {"draft_ticket": False}}).status_code
            == 403
        )
        for bad in (
            {"rules": {"unknown": True}},
            {"rules": {"draft_ticket": "false"}},
            {"rules": {"draft_ticket": True}, "confirmation_required": False},
        ):
            assert client.patch("/api/permissions", json=bad, headers=headers).status_code == 422
        saved = client.patch(
            "/api/permissions", json={"rules": {"draft_ticket": False}}, headers=headers
        )
        assert saved.status_code == 200
        assert saved.json()["confirmation_required"] is True
        assert (
            next(row for row in saved.json()["rules"] if row["name"] == "draft_ticket")["enabled"]
            is False
        )


async def test_partial_provider_reports_are_preserved_and_flagged(store):
    meter = TurnMeter("partial", "groq", "m1", "text")
    meter.metrics["llm_calls"] = 2
    meter.add_usage({"input": 12, "output": 3})
    await store.record_usage(meter.record())
    report = await store.usage_report(7)
    assert report["totals"]["input_tokens"] == 12
    assert report["totals"]["unreported_turns"] == 1
    assert not report["records"][0]["usage_complete"]


async def test_provider_failure_records_unknown_usage_and_elapsed_time(factory, provider, store):
    async def fail(*_):
        await asyncio.sleep(0.002)
        raise TimeoutError("private provider response")

    provider.decide = fail
    result = factory()
    await result.session.start()
    await result.session.text("Conveyor fault")
    await drain(result)
    report = await store.usage_report(30)
    record = report["records"][0]
    assert record["outcome"] == "error"
    assert record["input_tokens"] is None
    assert record["llm_ms"] > 0
    assert record["audio_output_seconds"] == 0
    await result.session.close()
