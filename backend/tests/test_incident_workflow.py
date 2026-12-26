"""Incident flow tests use disposable SQLite and mocked provider/audio, never live calls."""

import json

from fennvox.tools import Tools
from test_engine import drain


async def test_spoken_asset_normalization_and_no_guess(store):
    tools = Tools(store, "synthetic")
    for spoken in ("CV04", "cv 04", "CV-04", "सी वी ०४"):
        result = await tools.run("lookup_equipment", {"asset_id": spoken})
        assert result["canonical_asset_id"] == "CV-04"
        assert result["outcome"] == "found"
    assert (await tools.run("lookup_equipment", {"asset_id": "CV-05"}))["outcome"] == "not_found"
    assert tools.current_asset is None


def lookup_only(provider):
    async def decide(history, usage):
        provider.calls.append(list(history))
        usage({"input": 10, "output": 3})
        args = {"asset_id": "Conveyor 04 unrecognized model spelling"}
        call = {"id": "lookup", "name": "lookup_equipment", "arguments": args}
        message = {
            "role": "assistant",
            "content": None,
            "tool_calls": [
                {
                    "id": "lookup",
                    "type": "function",
                    "function": {"name": "lookup_equipment", "arguments": json.dumps(args)},
                }
            ],
        }
        return call, message

    provider.decide = decide


async def test_incident_workflow_checks_once_and_requires_confirm(factory, provider, store):
    lookup_only(provider)
    result = factory()
    session = result.session
    await session.start()
    await session.text("Conveyor CV04 में grinding noise आ रही है, urgency high है।")
    await drain(result)
    records = await store.query("SELECT data FROM events WHERE kind='tool' ORDER BY id")
    assert [json.loads(row["data"])["name"] for row in records] == [
        "lookup_equipment",
        "list_existing_tickets",
        "draft_ticket",
    ]
    assert len(provider.calls) == 1
    assert len(await store.query("SELECT * FROM tickets")) == 0
    assert session.tools.active_draft is not None
    record = await store.session_record(session.id)
    assert record["session"]["outcome"] == "draft_pending"
    await session.text("confirm ticket")
    await drain(result)
    assert len(await store.query("SELECT * FROM tickets")) == 1
    record = await store.session_record(session.id)
    assert record["session"]["outcome"] == "ticket_created"
    report = await store.operations_report()
    assert report["summary"]["confirmed_tickets"] == 1
    assert len(report["handover"]["tickets"]) == 1
    await session.close()


async def test_blocked_draft_is_not_retried_or_enabled(factory, provider, store):
    await store.update_permissions({"draft_ticket": False, "create_ticket": False})
    lookup_only(provider)
    result = factory()
    session = result.session
    await session.start()
    await session.text("CV04 has grinding noise, urgency high")
    await drain(result)
    records = await store.query("SELECT data FROM events WHERE kind='tool' ORDER BY id")
    events = [json.loads(row["data"]) for row in records]
    assert [row["name"] for row in events] == [
        "lookup_equipment",
        "list_existing_tickets",
        "draft_ticket",
    ]
    assert events[-1]["result"]["error_code"] == "policy_blocked"
    assert not await store.tool_allowed("draft_ticket")
    assert not await store.tool_allowed("create_ticket")
    assert not await store.query("SELECT * FROM drafts")
    assert not await store.query("SELECT * FROM tickets")
    report = await store.operations_report()
    assert report["summary"]["blocked_sessions"] == 1
    assert report["handover"]["blocked"][0]["asset_id"] == "CV-04"
    await session.close()


async def test_asset_correction_preserves_reported_details(factory):
    session = factory().session
    session.remember_report("Conveyor CV04 में grinding noise आ रही है, urgency high है।")
    original = session.intake_issue
    session.remember_report("CV-04.")
    assert session.intake_issue == original
    assert session.intake_urgency == "high"
    session.remember_report("urgency high nahi")
    assert session.intake_urgency is None
