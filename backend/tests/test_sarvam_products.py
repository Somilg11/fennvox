"""Manuals from Document AI and boards from Mayura, against recorded shapes of their answers."""

import io
import json
import zipfile

import fennvox.app as module
import httpx
import pytest
from conftest import ORIGIN, sign_up
from fastapi.testclient import TestClient
from fennvox.manuals import ManualError, ManualReader
from fennvox.store import Store
from fennvox.translation import BATCH, Translator
from test_board import raise_ticket

PDF = b"%PDF-1.4 synthetic"


def connect(handler, **options):
    return httpx.AsyncClient(
        base_url="https://api.sarvam.ai", transport=httpx.MockTransport(handler), **options
    )


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(module, "store", Store(str(tmp_path / "products.sqlite3")))
    monkeypatch.setattr(module.models, "load", lambda: None)
    monkeypatch.setattr(module, "sarvam_ready", lambda: True)
    with TestClient(module.app) as value:
        yield value


def reader(statuses=("running", "completed"), start=201):
    left = list(statuses)

    def api(request):
        assert request.headers["api-subscription-key"] == "secret"
        if request.url.path.endswith("/parse"):
            assert b"application/pdf" in request.content and b"md" in request.content
            return httpx.Response(start, json={"job_id": "job-1"})
        if request.url.path.endswith("/status"):
            return httpx.Response(200, json={"status": left.pop(0)})
        return httpx.Response(200, json={"url": "https://files.example/result.zip"})

    def files(request):
        assert "api-subscription-key" not in request.headers
        output = io.BytesIO()
        with zipfile.ZipFile(output, "w") as archive:
            archive.writestr("manual.pdf/manual.md", "1. SET दबाइए")
            archive.writestr("manifest.json", "{}")
        return httpx.Response(200, content=output.getvalue())

    return ManualReader(connect(api, headers={"api-subscription-key": "secret"}), connect(files))


def test_manual_is_read_for_the_admin_who_sent_it(client, monkeypatch):
    monkeypatch.setattr(module, "manual_reader", reader())
    path = "/api/machines/manual"
    assert client.post(path, content=PDF, headers=ORIGIN).status_code == 401
    sign_up(client)
    assert client.post(path, content=PDF).status_code == 403
    assert client.post(path, content=b"MZ program", headers=ORIGIN).status_code == 400
    # Larger than any other request may be, up to its own limit.
    assert client.post(path, content=PDF + bytes(3 << 20), headers=ORIGIN).json() == {
        "job": "job-1"
    }
    assert client.post(path, content=PDF + bytes(10 << 20), headers=ORIGIN).status_code == 413
    assert client.get(f"{path}/job-1").json() == {"ready": False}
    done = client.get(f"{path}/job-1").json()
    assert done == {"ready": True, "text": "1. SET दबाइए", "cut": False}
    assert client.get(f"{path}/job-1").status_code == 404
    monkeypatch.setattr(module, "manual_reader", reader())
    client.post(path, content=PDF, headers=ORIGIN)
    sign_up(client, "Other Works")
    assert client.get(f"{path}/job-1").status_code == 404


async def test_unreadable_manual_is_explained():
    with pytest.raises(ManualError, match="20 clear pages"):
        await reader(start=400).start(PDF, "hi-IN")
    with pytest.raises(ManualError, match="could not read"):
        await reader(statuses=("rejected",)).text("job-1")


def translator(calls, fail=False, source="en-IN"):
    def handler(request):
        body = json.loads(request.content)
        calls.append(body)
        if fail:
            return httpx.Response(429)
        answer = {"translated_text": "अनुवाद " + body["input"], "source_language_code": source}
        return httpx.Response(200, json=answer)

    return Translator(connect(handler))


async def test_board_is_translated_once_and_keeps_the_original(store):
    ticket = await raise_ticket(store)
    await store.finish_ticket(ticket["id"], "Asha", "Belt changed")
    calls = []
    board = await store.ticket_board()
    for _ in range(2):
        shown = await translator(calls).board(store, board, "hi-IN")
        done = shown["done"][0]
        assert done["issue"].startswith("अनुवाद") and done["issue_original"] == ticket["issue"]
        assert done["done_note"] == "अनुवाद Belt changed"
    assert len(calls) == 2 and calls[0]["model"] == "mayura:v1"
    assert board["done"][0]["issue"] == ticket["issue"]


async def test_failed_translation_shows_the_original_and_waits(store):
    await raise_ticket(store)
    calls = []
    board = await store.ticket_board()
    broken = translator(calls, fail=True)
    for _ in range(3):
        assert await broken.board(store, board, "ta-IN") == board
    assert len(calls) == 1


async def test_one_refresh_translates_a_bounded_number(store):
    row = (await raise_ticket(store)) | {"done_note": None}
    calls = []
    many = {"open": [{**row, "issue": f"Fault number {n}"} for n in range(30)], "done": []}
    await translator(calls).board(store, many, "hi-IN")
    assert len(calls) == BATCH


async def test_same_language_is_left_alone_but_roman_hindi_gets_its_script():
    calls = []
    hindi = translator(calls, source="hi-IN")
    assert await hindi.translate("मोटर से आवाज़", "hi-IN") == "मोटर से आवाज़"
    assert (await hindi.translate("motor se awaaz", "hi-IN")).startswith("अनुवाद")


def test_board_page_accepts_only_known_languages(client, monkeypatch):
    company = sign_up(client)
    monkeypatch.setattr(module, "translator", translator([]))
    page = f"/api/links/board/{company}"
    assert client.get(page, params={"language": "hi-IN"}).json()["can_translate"] is True
    assert client.get(page, params={"language": "xx"}).status_code == 422
