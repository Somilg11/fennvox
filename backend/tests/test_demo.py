"""Public demo: call limits, the viewer account and the sample factory."""

from datetime import UTC, datetime, timedelta

import fennvox.app as module
import pytest
from conftest import HELLO, sign_up
from fastapi.testclient import TestClient
from fennvox.config import Settings
from fennvox.insights import Insights
from fennvox.limits import COOLDOWN, DailyMinutes, VisitorLimit, visitor
from fennvox.showcase import CALLS, MACHINES, Showcase
from fennvox.store import Store

SITE = "https://demo.example"
ORIGIN = {"origin": SITE}
VIEWER = {"email": "viewer@fennvox.example", "password": "explore-fennvox"}


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(module, "store", Store(str(tmp_path / "demo.sqlite3")))
    monkeypatch.setattr(module.models, "load", lambda: None)
    monkeypatch.setattr(module.models, "ready", True)
    monkeypatch.setattr(module.provider, "configured", True)
    monkeypatch.setattr(module.settings, "origin", SITE)
    monkeypatch.setattr(module.settings, "demo_mode", True)
    # The session cookie is only sent over https, as on the real site.
    with TestClient(module.app, base_url="https://localhost") as value:
        yield value


def call(client, link, address="198.51.100.7", hello=HELLO):
    headers = {**ORIGIN, "x-real-ip": address, "x-forwarded-for": "10.0.0.1"}
    # The test client leaves secure cookies out of sockets; a browser on https sends them.
    headers["cookie"] = "; ".join(f"{name}={value}" for name, value in client.cookies.items())
    with client.websocket_connect(f"/ws?company={link}", headers=headers) as ws:
        ws.send_json(hello)
        answer = ws.receive_json()
        if answer["type"] == "ready":
            ws.send_json({"type": "end"})
        return answer.get("code") or answer["type"]


def enter(client):
    answer = client.post("/api/sign-in", json=VIEWER, headers=ORIGIN)
    assert answer.status_code == 200, answer.text
    return answer.json()


def test_one_address_gets_five_calls_and_then_waits(client):
    link = enter(client)["company"]["call_link"]
    client.cookies.clear()
    assert [call(client, link) for _ in range(6)] == ["ready"] * 5 + ["visitor_limit"]
    assert call(client, link, "198.51.100.8") == "ready"
    # Being the viewer lifts nothing, because everyone can be the viewer.
    enter(client)
    assert call(client, link) == "visitor_limit"


def test_the_pause_lasts_a_full_hour_from_the_last_call(monkeypatch):
    clock = [1000.0]
    monkeypatch.setattr("fennvox.limits.time.monotonic", lambda: clock[0])
    limit = VisitorLimit()
    for _ in range(3):
        assert limit.allow("a", 3)
        clock[0] += 600
    clock[0] += COOLDOWN - 601
    assert not limit.allow("a", 3)
    clock[0] += 2
    assert limit.allow("a", 3)


def test_visitor_address_cannot_be_chosen_freely():
    settings = Settings(origin=SITE)
    assert visitor({}, settings) == visitor({"x-real-ip": "junk"}, settings) == "unknown"
    assert visitor({"x-forwarded-for": "1.2.3.4"}, settings) == "unknown"
    assert visitor({"x-real-ip": "1.2.3.4, 198.51.100.7"}, settings) == "198.51.100.7"
    assert visitor({"x-real-ip": "::ffff:198.51.100.7"}, settings) == "198.51.100.7"
    homes = {visitor({"x-real-ip": f"2001:db8:1:2::{n}"}, settings) for n in range(1, 9)}
    assert homes == {"2001:db8:1:2::/64"}
    assert visitor({}, Settings(origin="http://localhost:3000")) is None


async def test_daily_minutes_hold_for_calls_at_the_same_time(store):
    minutes = DailyMinutes(store)
    first = await minutes.book(300, 6)
    second = await minutes.book(300, 6)
    assert first and first[1] == 300 and second and second[1] == 60
    assert await minutes.book(300, 6) is None
    await minutes.give_back(first[0], 290)
    third = await minutes.book(300, 6)
    assert third and third[1] == 290


def test_used_up_day_refuses_everyone_and_costs_no_attempt(client, monkeypatch):
    link = enter(client)["company"]["call_link"]
    monkeypatch.setattr(module.settings, "daily_call_minutes", 0)
    assert {call(client, link) for _ in range(7)} == {"daily_limit"}
    monkeypatch.setattr(module.settings, "daily_call_minutes", 60)
    assert call(client, link) == "ready"


def test_admins_of_the_company_have_no_address_limit(client, monkeypatch):
    monkeypatch.setattr(module.settings, "demo_mode", False)
    body = {"company": "Acme", "name": "Asha", "email": "a@a.example", "password": "long enough"}
    company = client.post("/api/sign-up", json=body, headers=ORIGIN).json()["company"]
    assert {call(client, company["call_link"]) for _ in range(7)} == {"ready"}


def test_a_call_can_never_be_longer_than_fifteen_minutes():
    assert Settings().session_seconds <= 900
    with pytest.raises(ValueError):
        Settings(session_seconds=901)


def test_viewer_sees_everything_and_changes_nothing(client):
    assert client.get("/api/access").json() == {"sign_up": False, "viewer": VIEWER}
    body = {"company": "New", "name": "X", "email": "x@x.example", "password": "long enough"}
    assert client.post("/api/sign-up", json=body, headers=ORIGIN).status_code == 403
    assert enter(client)["role"] == client.get("/api/me").json()["role"] == "viewer"
    pages = ("board", "machines", "permissions", "sessions", "engine", "operations", "analytics")
    for page in (*pages, "usage"):
        assert client.get(f"/api/{page}").status_code == 200, page
    # Every address that can change something, taken from the app itself.
    tried = 0
    for route in module.app.routes:
        for method in getattr(route, "methods", None) or ():
            if method in ("GET", "HEAD") or route.path in (
                "/api/sign-in",
                "/api/sign-up",
                "/api/sign-out",
            ):
                continue
            answer = client.request(method, route.path, json={}, headers=ORIGIN)
            assert answer.status_code == 403, (method, route.path, answer.text)
            tried += 1
    assert tried >= 8


def test_viewer_sign_in_ends_with_demo_mode(client, monkeypatch):
    enter(client)
    monkeypatch.setattr(module.settings, "demo_mode", False)
    assert client.get("/api/me").status_code == 401
    assert client.get("/api/access").json()["viewer"] is None
    assert client.post("/api/sign-in", json=VIEWER, headers=ORIGIN).status_code == 400


async def visit(company, session, hours):
    """A visitor's call and ticket from some hours ago."""
    at = (datetime.now(UTC) - timedelta(hours=hours)).isoformat()
    await company.start_call(session, "p", "m", {"name": "Guest", "phone": "9876543210"})
    await company.event(session, "transcript", {"role": "user", "text": "my secret words"})
    await company.execute("UPDATE sessions SET started=? WHERE id=?", (at, session))
    await company.execute(
        "INSERT INTO tickets(id,company_id,draft_id,asset_id,issue,urgency,created,raised_phone) "
        "VALUES (?,?,?,?,'Broken','low',?,'9876543210')",
        (session, company.id, session, "FM-02" if hours > 1 else "LB-03", at),
    )


async def test_visitors_are_hidden_from_viewers_and_deleted_after_an_hour(tmp_path):
    store = Store(str(tmp_path / "s.sqlite3"))
    await store.initialize()
    showcase = Showcase(store)
    await showcase.prepare()
    company = await showcase.company()
    assert company and len(await company.machines()) == len(MACHINES)
    await visit(company, "old", 2)
    await visit(company, "new", 0.2)
    view = Insights(company.path, company.id, company.name, viewer=True)
    seen = str(
        [
            await view.session_records(),
            await view.session_record("new"),
            await view.ticket_board(private=True),
            await view.operations_report(),
            await view.analytics(),
            await view.usage_report(30),
        ]
    )
    assert "secret" not in seen and "9876543210" not in seen
    assert (await view.analytics())["conversations"] == len(CALLS)
    await showcase.prepare()
    assert [row["id"] for row in await company.query("SELECT id FROM tickets WHERE id='old'")] == []
    left = await company.query("SELECT id FROM sessions WHERE id IN ('old','new')")
    assert [row["id"] for row in left] == ["new"]
    assert not await company.query("SELECT 1 FROM events WHERE session_id='old'")


async def test_samples_are_renewed_without_copies_or_a_new_link(tmp_path):
    store = Store(str(tmp_path / "s.sqlite3"))
    await store.initialize()
    await Showcase(store).prepare()
    first = await Showcase(store).company()
    await Showcase(store).prepare()
    again = await Showcase(store).company()
    assert first and again and first.id == again.id
    records = await again.session_records()
    assert len(records) == len(CALLS)
    kinds = {row["outcome"] for row in records}
    assert kinds == {"ticket_created", "lookup_only"}
    board = await again.ticket_board()
    assert len(board["open"]) == 4 and len(board["done"]) == 6


async def test_older_private_records_go_to_the_first_real_company(tmp_path):
    store = Store(str(tmp_path / "s.sqlite3"))
    await store.initialize()
    await store.execute("INSERT INTO sessions(id,started) VALUES ('private','2026-01-01')")
    await Showcase(store).prepare()
    owner = "SELECT company_id FROM sessions WHERE id='private'"
    assert (await store.query(owner))[0]["company_id"] is None
    real = await store.add_company("Real Works", "hash")
    assert (await store.query(owner))[0]["company_id"] == real.id


def test_demo_does_not_touch_other_companies(client, monkeypatch):
    monkeypatch.setattr(module.settings, "demo_mode", False)
    monkeypatch.setattr(module.settings, "origin", "http://localhost:3000")
    company = sign_up(client)
    monkeypatch.setattr(module.settings, "demo_mode", True)
    monkeypatch.setattr(module.settings, "origin", SITE)
    client.cookies.clear()
    assert enter(client)["company"]["id"] != company
    assert client.get(f"/api/sessions/{company}").status_code == 404


async def test_a_visitors_ticket_gives_way_to_a_new_sample(tmp_path):
    """An update can add a sample ticket for a machine that a visitor just reported."""
    store = Store(str(tmp_path / "s.sqlite3"))
    await store.initialize()
    await Showcase(store).prepare()
    company = await Showcase(store).company()
    await company.execute("DELETE FROM tickets WHERE asset_id='CV-04'")
    await visit(company, "new", 0.2)
    await company.execute("UPDATE tickets SET asset_id='CV-04' WHERE id='new'")
    await Showcase(store).prepare()
    board = await company.ticket_board()
    assert [t["id"] for t in board["open"] if t["asset_id"] == "CV-04"] != ["new"]
    assert len(board["open"]) == 4
