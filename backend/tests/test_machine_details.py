"""Machine notes: who may write them, what callers hear, and how they shape a report."""

import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

import fennvox.app as module
import pytest
from conftest import ORIGIN, sign_up
from fastapi.testclient import TestClient
from fennvox.machine_details import DraftRequest, MachineDetails, MachineDraft, draft_details
from fennvox.store import Store
from fennvox.tools import Tools
from test_engine import drain

GUIDE = {"task": "Set the timer", "steps": "1. Hold SET. 2. Choose minutes.", "from_notes": True}
DETAILS = {
    "model": "Acme B200",
    "about": "Moves boxes to the dock.",
    "other_names": ["badi belt", "बड़ी बेल्ट"],
    "problems": ["Belt slips"],
    "questions": ["Is the belt still moving?"],
    "guides": [{**GUIDE, "checked": True}, {**GUIDE, "task": "Reset it", "checked": False}],
}


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(module, "store", Store(str(tmp_path / "machines.sqlite3")))
    monkeypatch.setattr(module.models, "load", lambda: None)
    with TestClient(module.app) as value:
        yield value


def machine(**details):
    return {
        "asset_id": "CV-04",
        "name": "Conveyor 04",
        "location": "Packing line B",
        "details": {**DETAILS, **details},
    }


def tool_calls(provider, *calls):
    """The scripted model makes these calls in order."""
    left = list(calls)

    async def decide(history, usage):
        name, args = left.pop(0)
        function = {"name": name, "arguments": json.dumps(args)}
        message = {
            "role": "assistant",
            "content": None,
            "tool_calls": [{"id": "1", "type": "function", "function": function}],
        }
        return {"id": "1", "name": name, "arguments": args}, message

    provider.decide = decide


def spoken(result):
    return [e["text"] for e in result.events if e["type"] == "transcript" and e["role"] != "user"]


async def test_groq_draft_is_trimmed_and_keeps_checked_guides():
    draft = {
        "about": "A belt.",
        "other_names": ["belt", "belt", "x"] + [f"name {n}" for n in range(12)],
        "problems": ["Slips"],
        "questions": [],
        "guides": [{**GUIDE, "steps": "Replaced"}, {**GUIDE, "task": "Start", "from_notes": False}],
    }
    content = json.dumps({"details": draft, "unclear": ["Which year?"]})
    choice = SimpleNamespace(message=SimpleNamespace(content=content))
    create = AsyncMock(return_value=SimpleNamespace(choices=[choice]))
    client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
    request = DraftRequest(name="Conveyor", details=MachineDetails(**DETAILS))
    result = await draft_details(request, "openai/gpt-oss-20b", client)
    assert result.details.model == "Acme B200" and len(result.details.other_names) == 8
    guides = [(g.task, g.steps, g.from_notes, g.checked) for g in result.details.guides]
    assert guides[0] == ("Set the timer", GUIDE["steps"], True, True)
    assert guides[1][0] == "Start" and guides[1][2:] == (False, False) and len(guides) == 2
    sent = create.call_args.kwargs
    assert sent["response_format"]["json_schema"]["strict"] is True
    assert "Acme B200" in sent["messages"][1]["content"]


def test_details_need_an_admin_and_survive_a_plain_import(client, monkeypatch):
    body = {"name": "Conveyor 04", "notes": "Moves boxes"}
    assert client.post("/api/machines/draft", json=body, headers=ORIGIN).status_code == 401
    company = sign_up(client)
    monkeypatch.setattr(module, "groq_key", lambda: "")
    assert client.get("/api/machines/draft").json() == {"ready": False}
    assert client.post("/api/machines/draft", json=body, headers=ORIGIN).status_code == 503
    monkeypatch.setattr(module, "groq_key", lambda: "synthetic")
    draft = MachineDraft(details=MachineDetails(**DETAILS), unclear=[])
    monkeypatch.setattr(module, "draft_details", AsyncMock(return_value=draft))
    assert client.post("/api/machines/draft", json=body).status_code == 403
    proposed = client.post("/api/machines/draft", json=body, headers=ORIGIN).json()["details"]

    def saved():
        return next(m for m in client.get("/api/machines").json() if m["asset_id"] == "CV-04")

    assert saved()["details"] == {}
    row = {**machine(), "details": proposed}
    client.post("/api/machines", json={"machines": [row]}, headers=ORIGIN)
    assert saved()["details"] == DETAILS
    plain = {key: row[key] for key in ("asset_id", "name", "location")}
    client.post("/api/machines", json={"machines": [plain]}, headers=ORIGIN)
    assert saved()["details"] == DETAILS
    for page in (f"/api/links/call/{company}", f"/api/links/board/{company}"):
        assert "Acme B200" not in client.get(page).text


async def test_nicknames_find_the_machine_and_notes_stay_out_of_the_result(store):
    await store.save_machines([machine()])
    tools = Tools(store, "s")
    for name in ("Badi  Belt", "बड़ी बेल्ट", "the badi belt near the dock"):
        result = await tools.run("lookup_equipment", {"name": name})
        assert result["canonical_asset_id"] == "CV-04", name
    assert set(result["equipment"][0]) == {"asset_id", "name", "location"}


async def test_simple_question_is_answered_from_checked_notes_only(factory, provider, store):
    await store.save_machines([machine()])
    provider.answer_machine = AsyncMock(return_value="Hold SET, then choose the minutes.")
    lookup = ("lookup_equipment", {"asset_id": "CV-04"})
    tool_calls(provider, lookup, ("answer_from_notes", {}), lookup, ("answer_from_notes", {}))
    result = factory()
    await result.session.start()
    await result.session.text("How do I set the timer on CV-04?")
    await drain(result)
    assert spoken(result) == ["Hold SET, then choose the minutes."]
    assert result.session.intake_issue is None
    notes = provider.answer_machine.call_args.args[0]
    assert [guide["task"] for guide in notes["how_to"]] == ["Set the timer"]
    assert not await store.query("SELECT * FROM tickets")
    # Without notes the helper says so instead of letting the model guess.
    await result.session.text("How do I set the timer on FL-12?")
    await drain(result)
    assert "no notes" in spoken(result)[-1] and provider.answer_machine.await_count == 1
    await result.session.close()


async def test_asking_how_during_a_draft_does_not_confirm_it(factory, provider, store):
    await store.save_machines([machine(questions=[])])
    provider.answer_machine = AsyncMock(return_value="Hold SET.")
    lookup = ("lookup_equipment", {"asset_id": "CV-04"})
    tool_calls(provider, lookup, ("answer_from_notes", {}), ("ask", {"field": "confirmation"}))
    result = factory()
    await result.session.start()
    for text in ("CV-04 has a grinding noise, urgency high", "Timer kaise set karein?", "yes"):
        await result.session.text(text)
        await drain(result)
    assert not await store.query("SELECT * FROM tickets")
    assert "grinding" in result.session.intake_issue and "kaise" not in result.session.intake_issue
    await result.session.close()


async def test_the_admins_question_is_asked_once_and_joins_the_report(factory, provider, store):
    await store.save_machines([machine()])
    tool_calls(provider, ("lookup_equipment", {"asset_id": "CV-04"}))
    result = factory()
    await result.session.start()
    await result.session.text("CV-04 has a grinding noise, urgency high")
    await drain(result)
    assert spoken(result)[-1] == "Is the belt still moving?"
    assert result.session.tools.active_draft is None
    await result.session.text("No, it stopped")
    await drain(result)
    draft = result.session.tools.active_draft
    assert draft and "grinding noise, urgency high No, it stopped" in spoken(result)[-1]
    await result.session.close()


async def test_a_failed_translation_does_not_stop_the_report(factory, provider, store):
    await store.save_machines([machine()])
    provider.translate = AsyncMock(side_effect=TimeoutError)
    tool_calls(provider, ("lookup_equipment", {"asset_id": "CV-04"}))
    result = factory()
    result.session.language = "hi-IN"
    await result.session.start()
    await result.session.text("CV-04 kharab hai")
    await drain(result)
    assert spoken(result)[-1] == "Is the belt still moving?"
    await result.session.close()
