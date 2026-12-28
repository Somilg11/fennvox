"""Prism marks and Dictate notes, against recorded shapes of their answers."""

import asyncio
import json

import fennvox.app as module
import httpx
import pytest
from conftest import ORIGIN, sign_up
from fennvox.dictation import DictationError, write_note
from fennvox.safety import SafetyCheck, marked
from test_board import REPORT, raise_ticket
from test_sarvam_products import client, connect  # noqa: F401


def prism(calls, risk=0.97, status=200):
    def answer(request):
        assert request.url.path == "/v2/systemone"
        body = json.loads(request.content)
        assert body["model"] == "sarvam-prism"
        calls.append(body["state"])
        choice = {"type": "choice", "probabilities": {"people": risk, "work": 1 - risk}}
        return httpx.Response(status, json={"answers": {"risk": choice}})

    return SafetyCheck(connect(answer))


def test_only_an_understated_danger_is_marked():
    ticket = {"id": "MT-1", "urgency": "normal", "risk": 0.97}
    assert marked(ticket) == {"id": "MT-1", "urgency": "normal", "may_be_dangerous": True}
    assert not marked({**ticket, "urgency": "critical"})["may_be_dangerous"]
    assert not marked({**ticket, "risk": 0.7})["may_be_dangerous"]
    assert not marked({**ticket, "risk": None})["may_be_dangerous"]


async def test_each_ticket_is_checked_once(store):
    await raise_ticket(store)
    calls = []
    check = prism(calls)
    for _ in range(3):
        board = await store.ticket_board()
        check.watch(store, board["open"])
        check.watch(store, board["open"])  # A second screen asks at the same moment.
        await asyncio.gather(*check.running.values())
    assert calls == [{"machine": "Conveyor 04", "reported_fault": REPORT["issue"]}]
    assert (await store.ticket_board())["open"][0]["risk"] == 0.97


async def test_a_failed_check_waits_and_leaves_the_board_alone(store):
    await raise_ticket(store)
    calls = []
    check = prism(calls, status=503)
    for _ in range(3):
        check.watch(store, (await store.ticket_board())["open"])
        await asyncio.gather(*check.running.values())
    assert len(calls) == 1
    assert marked((await store.ticket_board())["open"][0])["may_be_dangerous"] is False


def dictate(seen, answer):
    def reply(request):
        assert request.url.path == "/v2/dictate"
        seen.append(request.content)
        return answer

    return connect(reply)


async def test_a_note_is_written_with_the_machine_names():
    seen = []
    api = dictate(seen, httpx.Response(200, json={"text": " Replaced the belt on CV-04. "}))
    note = await write_note(api, b"sound", "audio/webm;codecs=opus", ["CV-04", "बड़ी बेल्ट"])
    assert note == "Replaced the belt on CV-04."
    assert "बड़ी बेल्ट".encode() in seen[0] and b"note.webm" in seen[0]


@pytest.mark.parametrize(
    "audio,kind,answer",
    [
        (b"", "audio/webm", None),
        (b"sound", "text/html", None),
        (b"sound", "audio/mp4", httpx.Response(200, json={"text": ""})),
        (b"sound", "audio/mp4", httpx.Response(400, json={})),
    ],
)
async def test_recordings_that_cannot_become_a_note(audio, kind, answer):
    with pytest.raises(DictationError):
        await write_note(dictate([], answer), audio, kind, [])


def test_only_a_signed_in_admin_can_dictate(client, monkeypatch):  # noqa: F811
    api = dictate([], httpx.Response(200, json={"text": "Changed the ribbon"}))
    monkeypatch.setattr(module, "sarvam", api)
    headers = {**ORIGIN, "content-type": "audio/webm"}
    assert client.post("/api/repair-note", content=b"x", headers=headers).status_code == 401
    sign_up(client)
    answer = client.post("/api/repair-note", content=b"x", headers=headers)
    assert answer.json() == {"text": "Changed the ribbon"}
    monkeypatch.setattr(module, "sarvam", dictate([], httpx.Response(503)))
    assert client.post("/api/repair-note", content=b"x", headers=headers).status_code == 502
