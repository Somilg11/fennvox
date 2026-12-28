"""What went wrong in the first real calls: garbled steps, names as IDs and unlisted faults."""

import asyncio
import json
import struct

import numpy as np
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


@pytest.mark.parametrize(
    "text,level",
    [
        ("रैपिंग मशीन झटके से शुरू हो रही है। प्राथमिकता नॉर्मल है।", "normal"),
        ("कन्वेयर बंद है, अर्जेंसी हाई है", "high"),
        ("हाई है।", "high"),
        ("क्रिटिकल", "critical"),
        ("मशीन कम चल रही है", None),
    ],
)
def test_urgency_in_hindi_letters(factory, text, level):
    session = factory().session
    session.remember_report(text)
    assert session.intake_urgency == level


@pytest.mark.parametrize("second,expected", [(8, 16), (1, 8)])
async def test_speech_is_kept_when_the_caller_goes_on(factory, models, second, expected):
    """Eight loud frames, a pause, then more speech or a cough before the words are known."""
    heard = []

    async def slow(audio):
        heard.append(int((np.abs(audio) > 0.1).sum()) // 512)
        if len(heard) == 1:
            await asyncio.sleep(30)
        return "Conveyor 04 is grinding. High urgency."

    models.transcribe = slow
    result = factory()
    await result.session.start()
    sequence = 0
    for loud, frames in ((True, 8), (False, 20), (True, second), (False, 20)):
        for _ in range(frames):
            samples = np.full(512, 8000 if loud else 0, dtype="<i2").tobytes()
            await result.session.audio(struct.pack("<4sII", b"FVX1", sequence, 16000) + samples)
            sequence += 1
        await asyncio.sleep(0.02)
    await drain(result)
    assert heard == [8, expected]
    assert result.session.unheard is None
    said = [e["text"] for e in result.events if e["type"] == "transcript" and e["role"] == "user"]
    assert said == ["Conveyor 04 is grinding. High urgency."]
    await result.session.close()


async def test_a_fault_is_remembered_when_the_urgency_comes_later(factory, store):
    machines = await store.machines()
    session = factory().session
    session.remember_report("How do I change the belt speed?", machines=machines)
    session.remember_report("Forklift 12 ka fork dheere neeche aa raha hai", machines=machines)
    assert session.intake_issue is None
    session.remember_report("high", machines=machines)
    assert session.intake_issue == "Forklift 12 ka fork dheere neeche aa raha hai"


async def test_a_fault_already_told_is_not_asked_for_again(factory, provider, store):
    async def forgetful(*_):
        asset = result.session.tools.current_asset
        name, arguments = (
            ("ask", {"field": "issue"}) if asset else ("lookup_equipment", {"name": "Conveyor 04"})
        )
        return {"id": "c", "name": name, "arguments": arguments}, {}

    provider.decide = forgetful
    result = factory()
    await result.session.start()
    await result.session.text("Conveyor 04 is wobbling a lot")
    await drain(result)
    assert result.session.last_question == "urgency"
    await result.session.text("critical")
    await drain(result)
    draft = next(event["draft"] for event in result.events if event["type"] == "draft")
    assert draft["issue"] == "Conveyor 04 is wobbling a lot"
    assert draft["reported_urgency"] == "critical"
    await result.session.close()
