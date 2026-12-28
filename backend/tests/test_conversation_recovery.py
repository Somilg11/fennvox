"""What went wrong in the first real calls: garbled steps, names as IDs and unlisted faults."""

import json

import pytest
from fennvox.tools import Tools, named_assets
from test_engine import drain


@pytest.fixture
def assets():
    return [
        {"asset_id": "FM-02", "name": "Filling machine 02", "details": {"other_names": ["filler"]}},
        {"asset_id": "FM-03", "name": "Filling machine", "details": {}},
        {"asset_id": "SW-01", "name": "Shrink wrapper", "details": {"other_names": ["रैपिंग मशीन"]}},
    ]


@pytest.mark.parametrize(
    "text,expected",
    [
        ("It's filling machine 02.", ["FM-02"]),
        ("filling machine 2 leaks", ["FM-02"]),
        ("filling machine two leaks", ["FM-02"]),
        ("filling machine zero two leaks", ["FM-02"]),
        ("the filling machine leaks", ["FM-03"]),
        ("रैपिंग मशीन में फिल्म फट रही है।", ["SW-01"]),
        ("the filler and the shrink wrapper", ["FM-02", "SW-01"]),
        ("something is wrong", []),
    ],
)
def test_complete_names_are_recognised(assets, text, expected):
    assert named_assets(text, assets) == expected


async def test_a_name_in_the_id_field_is_found(store):
    found = await Tools(store, "s").run("lookup_equipment", {"asset_id": "conveyor 4"})
    assert found["canonical_asset_id"] == "CV-04"
    unknown = await Tools(store, "s").run("lookup_equipment", {"asset_id": "04"})
    assert unknown["outcome"] == "not_found"


async def test_unusable_replies_do_not_end_the_report(factory, provider):
    async def nonsense(*_):
        raise ValueError("no tool call")

    provider.decide = nonsense
    result = factory()
    await result.session.start()
    await result.session.text("Conveyor 04 puts boxes down crooked. Low urgency.")
    await drain(result)
    assert not any(event["type"] == "error" for event in result.events)
    draft = next(event["draft"] for event in result.events if event["type"] == "draft")
    assert draft["asset_id"] == "CV-04"
    assert draft["reported_urgency"] == "low"
    await result.session.close()


async def test_the_callers_words_correct_a_garbled_lookup(factory, provider):
    async def garbled(*_):
        arguments = {"name": "conveyer zero four"}
        return {"id": "c", "name": "lookup_equipment", "arguments": arguments}, {}

    provider.decide = garbled
    result = factory()
    await result.session.start()
    await result.session.text("Conveyor 04 is grinding. High urgency.")
    await drain(result)
    assert any(event["type"] == "draft" for event in result.events)
    assert "could not find" not in json.dumps(result.events)
    await result.session.close()


async def test_only_a_described_fault_becomes_an_issue(factory, store):
    machines = await store.machines()
    session = factory().session
    session.remember_report("Conveyor 04, high urgency please.", machines=machines)
    assert session.intake_urgency == "high" and session.intake_issue is None
    session.remember_report("How do I set the priority high on it?", machines=machines)
    assert session.intake_issue is None
    said = "Conveyor 04 ka roller dheere ghoom raha hai, urgency high hai."
    session.remember_report(said, machines=machines)
    assert session.intake_issue == said
    # An issue already known is not replaced by what comes with the urgency.
    session.remember_report("Send someone quickly, high urgency.", machines=machines)
    assert session.intake_issue == said


@pytest.mark.parametrize("arguments", [{"asset_id": "CV-04"}, {"name": None}, {}])
async def test_a_machine_nobody_named_is_not_looked_up(factory, provider, arguments):
    async def invented(*_):
        return {"id": "c", "name": "lookup_equipment", "arguments": arguments}, {}

    provider.decide = invented
    result = factory()
    await result.session.start()
    await result.session.text("It is leaking from the nozzle.")
    await drain(result)
    assert not any(event["type"] == "tool" for event in result.events)
    assert result.session.last_question == "asset"
    await result.session.close()


async def test_spoken_numbers_allow_a_lookup(factory):
    session = factory().session
    session.remember_report("कन्वेयर चार खराब है")
    assert session.was_said({"asset_id": "CV-04"})
