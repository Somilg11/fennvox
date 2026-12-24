import asyncio

import pytest
from fennvox.tools import Draft, Lookup, Tools
from pydantic import ValidationError


async def draft(tools, asset="CV-04", issue="Grinding noise at the motor"):
    await tools.run("lookup_equipment", {"asset_id": asset})
    return (
        await tools.run(
            "draft_ticket", {"asset_id": asset, "issue": issue, "reported_urgency": "high"}
        )
    )["draft"]


def test_tool_argument_validation():
    with pytest.raises(ValidationError):
        Lookup()
    with pytest.raises(ValidationError):
        Draft(asset_id="CV-04", issue="noise", reported_urgency="urgent")
    with pytest.raises(ValidationError):
        Lookup(asset_id="CV-04", injected=True)


async def test_lookup_is_grounded_and_draft_requires_lookup(store):
    tools = Tools(store, "a")
    assert (await tools.run("lookup_equipment", {"asset_id": "fake"}))["equipment"] == []
    with pytest.raises(ValueError, match="verify"):
        await tools.run(
            "draft_ticket",
            {"asset_id": "CV-04", "issue": "Motor is grinding", "reported_urgency": "high"},
        )
    found = await tools.run("lookup_equipment", {"name": "conveyor"})
    assert found["equipment"][0]["asset_id"] == "CV-04"


async def test_explicit_confirmation_and_presentation(store):
    tools = Tools(store, "a")
    d = await draft(tools)
    args = {"draft_id": d["id"], "confirmation": True}
    with pytest.raises(ValueError, match="confirmation"):
        await tools.run("create_ticket", args)
    tools.confirmed = d["id"]
    with pytest.raises(ValueError, match="presented"):
        await tools.run("create_ticket", args)
    await tools.presented(d["id"])
    result = await tools.run("create_ticket", args)
    assert result["ticket"]["duplicate"] is False
    repeat = await tools.run("create_ticket", args)
    assert repeat["ticket"]["id"] == result["ticket"]["id"]
    assert repeat["ticket"]["duplicate"] is True


async def test_session_isolation_and_new_draft_revokes_grant(store):
    a, b = Tools(store, "a"), Tools(store, "b")
    d = await draft(a)
    await a.presented(d["id"])
    b.active_draft = b.confirmed = d["id"]
    with pytest.raises(ValueError, match="session"):
        await b.run("create_ticket", {"draft_id": d["id"], "confirmation": True})
    a.confirmed = d["id"]
    new = await draft(a, issue="Belt has stopped moving")
    assert new["id"] != d["id"] and a.confirmed is None


async def test_atomic_duplicates_across_sessions_and_paraphrases(store):
    a, b = Tools(store, "a"), Tools(store, "b")
    da = await draft(a)
    db = await draft(b, issue="The motor sounds very noisy")
    for tools, d in [(a, da), (b, db)]:
        await tools.presented(d["id"])
        tools.confirmed = d["id"]
    results = await asyncio.gather(
        *[
            tools.run("create_ticket", {"draft_id": d["id"], "confirmation": True})
            for tools, d in [(a, da), (b, db)]
        ]
    )
    assert len({r["ticket"]["id"] for r in results}) == 1
    assert sum(r["ticket"]["duplicate"] for r in results) == 1
    assert len(await store.query("SELECT * FROM tickets")) == 1
    assert "existing_ticket" in await a.run(
        "draft_ticket",
        {
            "asset_id": "CV-04",
            "issue": "Another similar grinding fault",
            "reported_urgency": "normal",
        },
    )
