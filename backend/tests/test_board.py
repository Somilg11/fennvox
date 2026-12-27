import sqlite3

import pytest
from conftest import HELLO, ORIGIN, PASSWORD, email, sign_up
from fastapi.testclient import TestClient
from fennvox import app as module
from fennvox.access import Access, Admin, hash_password, password_matches
from fennvox.store import Store
from fennvox.tools import Tools, explicit_asset_ids
from starlette.websockets import WebSocketDisconnect

REPORT = {"asset_id": "CV-04", "issue": "Conveyor is grinding", "reported_urgency": "high"}


async def raise_ticket(store, session="one"):
    await store.start_call(session, "p", "m", {"name": "Ravi", "phone": "9876543210"})
    tools = Tools(store, session)
    await tools.run("lookup_equipment", {"asset_id": "CV-04"})
    draft = (await tools.run("draft_ticket", REPORT))["draft"]
    await tools.presented(draft["id"])
    tools.confirmed = draft["id"]
    confirm = {"draft_id": draft["id"], "confirmation": True}
    return (await tools.run("create_ticket", confirm))["ticket"]


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(module, "store", Store(str(tmp_path / "board.sqlite3")))
    monkeypatch.setattr(module.models, "load", lambda: None)
    with TestClient(module.app) as value:
        yield value


def sign_in(client, company="Acme Steel", password=PASSWORD):
    body = {"email": email(company).upper(), "password": password}
    return client.post("/api/sign-in", json=body, headers=ORIGIN).status_code


async def test_finished_machine_can_be_reported_again(store):
    first = await raise_ticket(store)
    assert await store.finish_ticket(first["id"], "Asha", "Belt changed")
    assert not await store.finish_ticket(first["id"], "Someone", "")
    # The same fault, word for word, is a new ticket once the old one is done.
    second = await raise_ticket(store, "two")
    assert second["id"] != first["id"] and not second["duplicate"]
    board = await store.ticket_board()
    assert [ticket["id"] for ticket in board["open"]] == [second["id"]]
    assert (board["done"][0]["done_by"], board["done"][0]["done_note"]) == ("Asha", "Belt changed")
    assert not await store.reopen_ticket(first["id"])
    assert await store.finish_ticket(second["id"], "Asha", "")
    assert await store.reopen_ticket(first["id"])


async def test_first_company_adopts_records_from_before_companies(tmp_path):
    path = str(tmp_path / "old.sqlite3")
    with sqlite3.connect(path) as db:
        db.executescript("""
            CREATE TABLE tickets (id TEXT PRIMARY KEY, draft_id TEXT UNIQUE, asset_id TEXT,
              issue TEXT, urgency TEXT, fingerprint TEXT UNIQUE, created TEXT);
            CREATE TABLE sessions (
              id TEXT PRIMARY KEY, started TEXT, ended TEXT, provider TEXT, model TEXT);
            INSERT INTO tickets VALUES ('MT-1','d','CV-04','Noise','high','f','2026');
            INSERT INTO sessions VALUES ('s','2026-01-01T00:00:00+00:00',NULL,'p','m');
        """)
    store = Store(path)
    await store.initialize()
    await store.initialize()
    first = await store.add_company("First", "hash")
    second = await store.add_company("Second", "hash")
    assert [ticket["id"] for ticket in (await first.ticket_board())["open"]] == ["MT-1"]
    assert [call["id"] for call in await first.session_records()] == ["s"]
    assert not (await second.ticket_board())["open"] and not await second.session_records()


async def test_companies_never_share_tickets_calls_machines_or_rules(client):
    acme = await module.store.linked("call", sign_up(client))
    ticket = await raise_ticket(acme)
    other = await module.store.linked("call", sign_up(client, "Bharat Mills"))
    # Same machine ID and same words, but a different factory.
    assert not (await raise_ticket(other, "two"))["duplicate"]
    done = f"/api/tickets/{ticket['id']}/done"
    assert client.post(done, json={}, headers=ORIGIN).status_code == 409
    assert client.get("/api/sessions/one").status_code == 404
    assert [call["id"] for call in client.get("/api/sessions").json()] == ["two"]
    client.request("DELETE", "/api/machines/CV-04", headers=ORIGIN)
    client.patch("/api/permissions", json={"rules": {"draft_ticket": False}}, headers=ORIGIN)
    assert len(await acme.machines()) == 4 and await acme.tool_allowed("draft_ticket")
    assert len(await other.machines()) == 3 and not await other.tool_allowed("draft_ticket")
    assert len((await acme.ticket_board())["open"]) == 1


async def test_everyone_reads_the_board_but_only_an_admin_finishes_a_ticket(client):
    company = await module.store.linked("call", sign_up(client))
    ticket = await raise_ticket(company)
    client.cookies.clear()
    done = f"/api/tickets/{ticket['id']}/done"
    public = client.get(f"/api/links/board/{company.id}")
    assert public.json()["open"][0]["raised_by"] == "Ravi"
    assert "9876543210" not in public.text
    assert client.get("/api/links/board/acme-steel").status_code == 404
    assert client.post(done, json={}, headers=ORIGIN).status_code == 401
    for path in ("me", "board", "machines", "sessions", "sessions/one", "permissions"):
        assert client.get(f"/api/{path}").status_code == 401, path
    assert sign_in(client, "Acme Steel") == 200
    assert client.get("/api/board").json()["open"][0]["raised_phone"] == "9876543210"
    assert client.post(done, json={}).status_code == 403  # No origin.
    result = client.post(done, json={"note": "Fixed"}, headers=ORIGIN).json()
    assert not result["open"] and result["done"][0]["done_by"] == "Asha"
    client.post("/api/sign-out", headers=ORIGIN)
    assert client.get("/api/me").status_code == 401


async def test_a_later_caller_never_receives_the_first_callers_phone(store):
    await raise_ticket(store)
    tools = Tools(store, "two")
    await tools.run("lookup_equipment", {"asset_id": "CV-04"})
    results = [
        await tools.run("list_existing_tickets", {"asset_id": "CV-04"}),
        await tools.run("draft_ticket", REPORT),
    ]
    assert "Ravi" in str(results) and "9876543210" not in str(results)


def test_sign_up_rules_and_guessing_limit(client, monkeypatch):
    sign_up(client)
    body = {"company": "ACME steel", "name": "X", "email": "x@x.example", "password": PASSWORD}
    assert client.post("/api/sign-up", json=body, headers=ORIGIN).status_code == 409
    taken = {**body, "company": "Other", "email": email("Acme Steel")}
    assert client.post("/api/sign-up", json=taken, headers=ORIGIN).status_code == 409
    assert (
        client.post("/api/sign-up", json={**taken, "email": "x"}, headers=ORIGIN).status_code == 422
    )
    short = {**body, "company": "Short", "password": "1234567"}
    assert client.post("/api/sign-up", json=short, headers=ORIGIN).status_code == 422
    monkeypatch.setattr(module.settings, "allow_signup", False)
    assert client.post("/api/sign-up", json=body, headers=ORIGIN).status_code == 403
    assert sign_in(client, "Nobody") == 400
    assert [sign_in(client, password="wrong") for _ in range(11)] == [400] * 10 + [429]
    assert sign_in(client) == 429


def test_machine_list_import_updates_known_ids_and_is_all_or_nothing(client):
    sign_up(client)
    press = {"asset_id": "m/c-12-a", "name": "Press 12", "location": "Hall 2"}
    conveyor = {"asset_id": "CV 04", "name": "Main conveyor", "location": "Hall 1"}

    def save(*machines):
        return client.post("/api/machines", json={"machines": machines}, headers=ORIGIN)

    result = save(press, conveyor).json()
    assert (result["added"], result["updated"], len(result["machines"])) == (1, 1, 5)
    assert {**conveyor, "asset_id": "CV-04", "details": {}} in result["machines"]
    assert save({**press, "name": "New"}, conveyor, {**conveyor}).status_code == 409
    assert save({**press, "name": "New"}, {**press, "asset_id": "<b>"}).status_code == 422
    assert save(*[{**press, "asset_id": f"X-{n}"} for n in range(997)]).status_code == 409
    assert {**press, "asset_id": "M/C-12-A", "details": {}} in client.get("/api/machines").json()
    path = "/api/machines/M%2FC-12-A"
    assert client.request("DELETE", path, headers=ORIGIN).status_code == 200
    assert client.request("DELETE", path, headers=ORIGIN).status_code == 404


def test_ids_from_real_lists_are_recognised_in_speech():
    assets = [{"asset_id": item} for item in ("CV-04", "CV-04-A", "M/C-12", "PRESS 5", "1042")]
    for text, expected in {
        "cv04 band hai": ["CV-04"],
        "CV 04 A se awaaz": ["CV-04-A"],
        "M C 12 leaking": ["M/C-12"],
        "press-5 and 1042": ["PRESS 5", "1042"],
        "सीवी 04 खराब": ["CV-04"],
        "cv-041": [],
        "11042": [],
    }.items():
        assert explicit_asset_ids(text, assets) == expected, text


async def test_company_without_an_email_signs_in_by_name_until_it_adds_one(client):
    from fennvox.access import hash_password

    await module.store.add_company("Old Mills", hash_password(PASSWORD))

    def enter(value):
        body = {"email": value, "password": PASSWORD}
        return client.post("/api/sign-in", json=body, headers=ORIGIN)

    assert enter("old  MILLS").json()["name"] == "Old Mills"
    change = {"email": "asha@old.example", "admin_name": "Asha"}
    assert client.patch("/api/company", json=change, headers=ORIGIN).status_code == 200
    assert enter("Old Mills").status_code == 400
    assert enter("asha@old.example").json()["name"] == "Asha"


def test_settings_change_links_number_name_and_password(client):
    company = sign_up(client)
    other = TestClient(module.app)
    sign_up(other, "Bharat Mills")

    def change(**values):
        return client.patch("/api/company", json=values, headers=ORIGIN)

    saved = change(call_link="acme-call", board_link="acme-board", phone="+911800123456").json()
    assert saved["phone"] == "+911800123456"
    page = client.get("/api/links/call/acme-call").json()
    assert page == {**{k: saved[k] for k in ("name", "phone", "call_link", "board_link")}}
    assert client.get("/api/links/board/acme-board").json()["call_link"] == "acme-call"
    assert client.get(f"/api/links/call/{company}").status_code == 404
    assert change(phone="").json()["phone"] is None
    assert change(name="Acme Works").json()["name"] == "Acme Works"
    assert change(admin_name="Meera").json()["admin_name"] == "Meera"
    assert client.get("/api/me").json()["name"] == "Meera"
    assert change(email="admin@bharat-mills.example").status_code == 409
    assert change(email="Meera@Acme.example").json()["email"] == "meera@acme.example"
    assert change(email=email("Acme Works")).status_code == 200
    assert change(name="bharat  mills").status_code == 409
    taken = {"board_link": "acme-board"}
    assert other.patch("/api/company", json=taken, headers=ORIGIN).status_code == 409
    for bad in ({"call_link": "../x"}, {"call_link": "abc"}, {"call_link": None}, {"id": "x"}, {}):
        assert change(**bad).status_code == 422, bad
    # A new password signs out other browsers but not this one.
    second = TestClient(module.app)
    assert sign_in(second, "Acme Works") == 200
    body = {"current": "wrong", "password": "another password"}
    assert client.post("/api/company/password", json=body, headers=ORIGIN).status_code == 400
    body["current"] = PASSWORD
    assert client.post("/api/company/password", json=body, headers=ORIGIN).status_code == 200
    assert client.get("/api/me").status_code == 200
    assert second.get("/api/me").status_code == 401
    assert sign_in(second, "Acme Works") == 400
    assert sign_in(second, "Acme Works", "another password") == 200


def test_a_call_needs_a_company_link_a_name_and_a_phone(client, monkeypatch):
    monkeypatch.setattr(module.models, "ready", True)
    monkeypatch.setattr(module.provider, "configured", True)
    company = sign_up(client)
    with (
        client.websocket_connect("/ws?company=unknown", headers=ORIGIN) as ws,
        pytest.raises(WebSocketDisconnect),
    ):
        ws.receive_json()
    for bad in ({**HELLO, "phone": "12"}, {**HELLO, "name": " "}, {"type": "text"}, []):
        with client.websocket_connect(f"/ws?company={company}", headers=ORIGIN) as ws:
            ws.send_json(bad)
            assert ws.receive_json()["code"] == "caller"
    assert client.get("/api/sessions").json() == []


def test_public_health_reveals_nothing_about_the_setup(client):
    assert set(client.get("/api/health").json()) == {
        "ready",
        "busy",
        "language",
        "languages",
        "speech_backend",
    }


def test_signed_cookie_cannot_be_changed_or_expire_late(monkeypatch):
    access, asha = Access("secret"), Admin("acme", "Asha", "key")
    cookie = access.issue(asha)
    assert access.read(cookie) == asha
    body, signature = cookie.split(".")
    forged = Access("other").issue(asha)
    for bad in ("", "x", body, f"{body}A.{signature}", f"é.{signature}", forged, f"{body}.é"):
        assert access.read(bad) is None
    monkeypatch.setattr("fennvox.access.LIFETIME", -1)
    assert access.read(access.issue(asha)) is None


def test_passwords_are_salted_and_unknown_accounts_never_match():
    saved = hash_password("secret pass")
    assert saved != hash_password("secret pass") and "secret" not in saved
    assert password_matches("secret pass", saved)
    assert not password_matches("other", saved) and not password_matches("secret pass", None)


async def test_plain_yes_confirms_only_after_the_readback(factory):
    session = factory().session
    for text in ("yes", "Haan.", "हाँ", "जी हाँ।", "haan, ticket bana do", "confirm ticket"):
        assert session.confirms(text), text
    for text in ("yes but it is AC-07", "haan nahi", "yesterday"):
        assert not session.confirms(text), text
    session.last_question = "urgency"
    assert not session.confirms("yes") and session.confirms("confirm ticket")
