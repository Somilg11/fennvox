import asyncio
import contextlib
import json
import logging
import secrets
import time
from collections.abc import Awaitable, Callable
from contextlib import asynccontextmanager
from typing import Annotated, Any, Literal

import httpx
from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.websockets import WebSocketDisconnect

from .access import (
    COOKIE,
    LIFETIME,
    Access,
    Admin,
    Limiter,
    hash_password,
    password_key,
    password_matches,
)
from .company import MAX_MACHINES, Company
from .config import Settings
from .dictation import MAX_NOTE, DictationError, write_note
from .engine import Session
from .http_guard import HttpGuard
from .insights import Insights
from .limits import DailyMinutes, VisitorLimit, visitor
from .machine_details import DraftRequest, MachineDetails, draft_details
from .manuals import MAX_TEXT, ManualError, ManualReader
from .models import Models
from .policy import PolicyUpdate
from .provider import Provider
from .safety import SafetyCheck, marked
from .showcase import Showcase
from .store import Store
from .tools import spoken_terms
from .translation import Language, Translator

logger = logging.getLogger("fennvox.app")
settings = Settings()
store = Store(settings.database)
models = Models(settings)
provider = Provider(settings)
sarvam = httpx.AsyncClient(
    base_url="https://api.sarvam.ai",
    timeout=20,
    headers={"api-subscription-key": settings.api_key("sarvam")},
)
storage = httpx.AsyncClient(timeout=20)
translator = Translator(sarvam)
safety = SafetyCheck(sarvam)
manual_reader = ManualReader(sarvam, storage)
# Which company uploaded each manual. A restart forgets them, and the admin uploads again.
manual_jobs: dict[str, str] = {}
access: Access
limiter = Limiter()
visitor_limit = VisitorLimit()
authoring_lock = asyncio.Lock()
active: set[str] = set()


async def keep_showcase(showcase: Showcase) -> None:
    """Renew the sample factory and delete what visitors left in it, for as long as we run."""
    while True:
        await asyncio.sleep(600)
        try:
            await showcase.prepare()
        except Exception:
            logger.exception("The sample factory was not renewed")


@asynccontextmanager
async def lifespan(app: FastAPI):
    global access
    await store.initialize()
    access = Access(await store.saved_secret("access_secret"))
    tasks: list[asyncio.Task] = [asyncio.create_task(asyncio.to_thread(models.load))]
    if settings.demo_mode:
        showcase = Showcase(store)
        await showcase.prepare()
        tasks.append(asyncio.create_task(keep_showcase(showcase)))
    yield
    for task in tasks:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task
    models.close()
    if speech := getattr(models, "speech", None):
        await speech.client.aclose()
    await provider.client.close()
    await sarvam.aclose()
    await storage.aclose()


app = FastAPI(title="fennvox", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
# Added first so it stays inside CORS: browsers can then read failure responses.
app.add_middleware(HttpGuard)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"])
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type"],
)


def local(request: Request) -> None:
    if not request.client or request.client.host not in ("127.0.0.1", "::1", "testclient"):
        raise HTTPException(403, "Local laptop access only")


def admin(request: Request) -> Admin:
    local(request)
    found = access.read(request.cookies.get(COOKIE, ""))
    if found is None:
        raise HTTPException(401, "Sign in first")
    if found.role == "viewer":
        if not settings.demo_mode:
            raise HTTPException(401, "Sign in first")
        # Decided here for every address at once, so a new one cannot forget it.
        if request.method not in ("GET", "HEAD"):
            raise HTTPException(403, "Viewers can look at everything but change nothing")
    return found


async def signed_in_company(found: Admin | None) -> Company | None:
    """None once the company is gone or its password changed after this sign-in."""
    rows = await store.query(
        "SELECT id,name,password FROM companies WHERE id=?", (found.company if found else "",)
    )
    if not found or not rows or password_key(rows[0]["password"]) != found.key:
        return None
    return Company(store.path, rows[0]["id"], rows[0]["name"], viewer=found.role == "viewer")


async def own_company(found: Annotated[Admin, Depends(admin)]) -> Company:
    """The signed-in admin's company, and the only one their requests can reach."""
    company = await signed_in_company(found)
    if company is None:
        raise HTTPException(401, "Sign in first")
    return company


SignedIn = Annotated[Admin, Depends(admin)]
Own = Annotated[Company, Depends(own_company)]


async def developer_view(company: Own) -> Insights:
    """Showcase views exist only in developer mode, and only for the signed-in company."""
    if not settings.developer_mode:
        raise HTTPException(404, "Developer mode is off")
    return Insights(company.path, company.id, company.name, viewer=company.viewer)


Developer = Annotated[Insights, Depends(developer_view)]


def same_origin(request: Request) -> None:
    if request.headers.get("origin") not in settings.origins:
        raise HTTPException(403, "Invalid origin")


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


# Sign-in ignores capitals and spaces around the address.
Email = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        to_lower=True,
        max_length=254,
        pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$",
    ),
]


class SignInRequest(Body):
    email: Annotated[
        str,
        StringConstraints(strip_whitespace=True, to_lower=True, min_length=2, max_length=254),
    ]
    password: str = Field(min_length=1, max_length=200)


class SignUpRequest(Body):
    company: str = Field(min_length=2, max_length=60)
    name: str = Field(min_length=1, max_length=60)
    email: Email
    password: str = Field(min_length=8, max_length=200)


class FinishRequest(Body):
    note: str = Field(default="", max_length=MAX_NOTE)


class MachineRequest(Body):
    asset_id: str = Field(min_length=2, max_length=20, pattern=r"^[A-Za-z0-9][A-Za-z0-9 ./_-]*$")
    name: str = Field(min_length=2, max_length=60)
    location: str = Field(min_length=1, max_length=60)
    details: MachineDetails | None = None


class ImportRequest(Body):
    machines: list[MachineRequest] = Field(min_length=1, max_length=MAX_MACHINES)


PublicLink = Annotated[str, Field(min_length=6, max_length=60, pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$")]


class CompanyUpdate(Body):
    name: str | None = Field(default=None, min_length=2, max_length=60)
    phone: str | None = Field(default=None, pattern=r"^(\+?[0-9]{3,15})?$")
    email: Email | None = None
    admin_name: str | None = Field(default=None, min_length=1, max_length=60)
    call_link: PublicLink | None = None
    board_link: PublicLink | None = None


class PasswordRequest(Body):
    current: str = Field(min_length=1, max_length=200)
    password: str = Field(min_length=8, max_length=200)


class Caller(Body):
    """Sent once when a call opens. Kept out of the address so it never reaches a log."""

    type: Literal["hello"]
    name: str = Field(min_length=2, max_length=60)
    phone: str = Field(default="", pattern=r"^(\+?[0-9]{10,15})?$")


async def admit(
    request: Request,
    response: Response,
    company: Company,
    name: str,
    saved: str,
    role: str = "admin",
) -> dict:
    response.set_cookie(
        COOKIE,
        access.issue(Admin(company.id, name, password_key(saved), role)),
        httponly=True,
        samesite="strict",
        secure=request.headers.get("origin", "").startswith("https://"),
        max_age=LIFETIME,
        path="/",
    )
    return {"name": name, "role": role, "company": await company.details()}


def slow_down(key: str) -> None:
    if not limiter.allow(key):
        raise HTTPException(429, "Too many attempts. Wait a minute, then try again")


@app.get("/api/access", dependencies=[Depends(local)])
async def sign_in_options() -> dict:
    """What the sign-in page offers. The viewer account is public on purpose."""
    viewer = {"email": settings.viewer_email, "password": settings.viewer_password}
    return {"sign_up": settings.signup_open, "viewer": viewer if settings.demo_mode else None}


@app.post("/api/sign-up", dependencies=[Depends(local), Depends(same_origin)])
async def sign_up(body: SignUpRequest, request: Request, response: Response) -> dict:
    if not settings.signup_open:
        raise HTTPException(403, "New companies are closed on this server")
    slow_down("sign-up")
    password = await asyncio.to_thread(hash_password, body.password)
    try:
        company = await store.add_company(body.company, password, body.email, body.name)
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from None
    return await admit(request, response, company, body.name, password)


@app.post("/api/sign-in", dependencies=[Depends(local), Depends(same_origin)])
async def sign_in(body: SignInRequest, request: Request, response: Response) -> dict:
    if settings.demo_mode and (body.email, body.password) == (
        settings.viewer_email.lower(),
        settings.viewer_password,
    ):
        sample = await Showcase(store).company()
        if sample is None:
            raise HTTPException(503, "The demo is not ready yet. Try again in a moment")
        row = (await store.query("SELECT password FROM companies WHERE id=?", (sample.id,)))[0]
        return await admit(request, response, sample, "Viewer", row["password"], "viewer")
    key = f"sign-in:{body.email}"
    slow_down(key)
    account = await store.account(body.email)
    saved = account["password"] if account else None
    if (
        not await asyncio.to_thread(password_matches, body.password, saved)
        or not account
        or not saved
    ):
        raise HTTPException(400, "Wrong email or password")
    limiter.clear(key)
    company = store.bind(account["id"], account["name"])
    return await admit(request, response, company, account["admin_name"] or account["name"], saved)


@app.post("/api/sign-out", dependencies=[Depends(local), Depends(same_origin)])
async def sign_out(response: Response) -> dict:
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}


@app.get("/api/me")
async def me(found: SignedIn, company: Own) -> dict:
    return {"name": found.name, "role": found.role, "company": await company.details()}


@app.get("/api/health", dependencies=[Depends(local)])
async def health() -> dict:
    """Public, so it says whether a call can start and nothing about the setup behind it."""
    hosted = settings.provider == "sarvam"
    return {
        "ready": models.ready and provider.configured,
        "busy": len(active) >= settings.max_sessions,
        "language": settings.language,
        "languages": ["en-IN", "hi-IN", "hinglish"] if hosted else ["en-IN"],
        "speech_backend": "sarvam" if hosted else "local",
    }


async def linked_company(page: str, link: str) -> tuple[Company, dict]:
    company = await store.linked(page, link)
    if company is None:
        raise HTTPException(404, "This link does not belong to any company")
    details = await company.details()
    # Each public page points to the other, and to the helpline when there is one.
    public = {key: details[key] for key in ("name", "phone", "call_link", "board_link")}
    return company, public


@app.get("/api/links/call/{link}", dependencies=[Depends(local)])
async def call_page(link: str) -> dict:
    return (await linked_company("call", link))[1]


def sarvam_ready() -> bool:
    return bool(settings.api_key("sarvam"))


async def show_board(company: Company, language: str | None, private: bool = False) -> dict:
    tickets = await company.ticket_board(private=private)
    ready = sarvam_ready()
    if ready:
        safety.watch(company, tickets["open"])
    if language and ready:
        tickets = await translator.board(company, tickets, language)
    shown = {part: [marked(ticket) for ticket in tickets[part]] for part in ("open", "done")}
    return {**tickets, **shown, "can_translate": ready}


@app.get("/api/links/board/{link}", dependencies=[Depends(local)])
async def board_page(link: str, language: Language | None = None) -> dict:
    company, public = await linked_company("board", link)
    return {**await show_board(company, language), **public}


@app.patch("/api/company", dependencies=[Depends(same_origin)])
async def update_company(
    body: CompanyUpdate, request: Request, response: Response, found: SignedIn, company: Own
) -> dict:
    changes = body.model_dump(exclude_unset=True)
    required = {key: value for key, value in changes.items() if key != "phone"}
    if not changes or None in required.values():
        raise HTTPException(422, "Nothing to change")
    if "phone" in changes:
        changes["phone"] = changes["phone"] or None
    try:
        await company.update_details(changes)
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from None
    # The cookie carries the name written on finished tickets.
    name = body.admin_name or found.name
    saved = (await store.query("SELECT password FROM companies WHERE id=?", (company.id,)))[0]
    return (await admit(request, response, company, name, saved["password"]))["company"]


@app.post("/api/company/password", dependencies=[Depends(same_origin)])
async def change_password(
    body: PasswordRequest, request: Request, response: Response, found: SignedIn, company: Own
) -> dict:
    """Signs out every other browser, because their cookies name the old password."""
    slow_down(f"password:{company.id}")
    saved = (await store.query("SELECT password FROM companies WHERE id=?", (company.id,)))[0]
    if not await asyncio.to_thread(password_matches, body.current, saved["password"]):
        raise HTTPException(400, "The current password is wrong")
    changed = await asyncio.to_thread(hash_password, body.password)
    await store.execute("UPDATE companies SET password=? WHERE id=?", (changed, company.id))
    return await admit(request, response, company, found.name, changed)


@app.get("/api/board")
async def board(company: Own, language: Language | None = None) -> dict:
    return await show_board(company, language, private=True)


@app.post("/api/tickets/{ticket_id}/done", dependencies=[Depends(same_origin)])
async def finish_ticket(
    ticket_id: str,
    body: FinishRequest,
    by: SignedIn,
    company: Own,
    language: Language | None = None,
) -> dict:
    if not await company.finish_ticket(ticket_id, by.name, body.note):
        raise HTTPException(409, "This ticket is already done or no longer exists")
    return await show_board(company, language, private=True)


@app.post("/api/tickets/{ticket_id}/reopen", dependencies=[Depends(same_origin)])
async def reopen_ticket(ticket_id: str, company: Own, language: Language | None = None) -> dict:
    if not await company.reopen_ticket(ticket_id):
        raise HTTPException(409, "This machine already has an open ticket")
    return await show_board(company, language, private=True)


@app.post("/api/repair-note", dependencies=[Depends(same_origin)])
async def repair_note(request: Request, company: Own) -> dict:
    """The body is the recording. Nothing is saved: the admin checks the text first."""
    need_sarvam()
    slow_down(f"dictate:{company.id}")
    audio = await request.body()
    terms = spoken_terms(await company.machines())[:200]
    try:
        kind = request.headers.get("content-type", "")
        return {"text": await write_note(sarvam, audio, kind, terms)}
    except DictationError as exc:
        raise HTTPException(400, str(exc)) from None
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("Dictation failed: %s", type(exc).__name__)
        raise HTTPException(502, "Sarvam could not write this now. Type the note") from None


@app.get("/api/machines")
async def machines(company: Own) -> list:
    return await company.machines()


def need_sarvam() -> None:
    if not sarvam_ready():
        raise HTTPException(503, "Add SARVAM_API_KEY to the server settings to use this")


@app.post("/api/machines/manual", dependencies=[Depends(same_origin)])
async def upload_manual(request: Request, company: Own, language: Language = "hi-IN") -> dict:
    """The body is the file itself. Reading takes a while, so the page asks for the result."""
    need_sarvam()
    slow_down(f"manual:{company.id}")
    data = await request.body()
    try:
        job = await manual_reader.start(data, language)
    except ManualError as exc:
        raise HTTPException(400, str(exc)) from None
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        logger.warning("Manual upload failed: %s", type(exc).__name__)
        raise HTTPException(502, "Sarvam could not read this now. Try again") from None
    while len(manual_jobs) >= 500:
        manual_jobs.pop(next(iter(manual_jobs)))
    manual_jobs[job] = company.id
    return {"job": job}


@app.get("/api/machines/manual/{job}")
async def read_manual(job: str, company: Own) -> dict:
    if manual_jobs.get(job) != company.id:
        raise HTTPException(404, "This file is no longer here. Upload it again")
    try:
        text = await manual_reader.text(job)
    except ManualError as exc:
        raise HTTPException(400, str(exc)) from None
    except Exception as exc:
        logger.warning("Manual reading failed: %s", type(exc).__name__)
        raise HTTPException(502, "Sarvam could not read this now. Try again") from None
    if text is None:
        return {"ready": False}
    manual_jobs.pop(job, None)
    return {"ready": True, "text": text[:MAX_TEXT], "cut": len(text) > MAX_TEXT}


@app.get("/api/machines/draft")
async def machine_drafts(_: SignedIn) -> dict:
    return {"ready": sarvam_ready()}


@app.post("/api/machines/draft", dependencies=[Depends(same_origin)])
async def draft_machine(body: DraftRequest, company: Own) -> dict:
    """A model proposes the details from the admin's own words. The admin saves them, or not."""
    need_sarvam()
    if authoring_lock.locked():
        raise HTTPException(429, "Another draft is being written. Try again in a moment")
    slow_down(f"draft:{company.id}")
    try:
        async with authoring_lock:
            return (
                await draft_details(body, settings.writer_model, settings.api_key("sarvam"))
            ).model_dump()
    except Exception as exc:
        logger.warning("Machine draft failed: %s", type(exc).__name__)
        raise HTTPException(502, "Sarvam could not write this. Try again, or fill it in") from None


@app.post("/api/machines", dependencies=[Depends(same_origin)])
async def save_machines(body: ImportRequest, company: Own) -> dict:
    """One form or a whole spreadsheet: known IDs are updated, new ones added."""
    rows = [{**row.model_dump(), "asset_id": row.asset_id.upper()} for row in body.machines]
    try:
        return await company.save_machines(rows)
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from None


@app.delete("/api/machines/{asset_id:path}", dependencies=[Depends(same_origin)])
async def remove_machine(asset_id: str, company: Own) -> list:
    if not await company.remove_machine(asset_id):
        raise HTTPException(404, "This machine is already gone")
    return await company.machines()


@app.get("/api/permissions")
async def permissions(company: Own) -> dict:
    return await company.permissions()


@app.patch("/api/permissions", dependencies=[Depends(same_origin)])
async def update_permissions(change: PolicyUpdate, company: Own) -> dict:
    await company.update_permissions(change.rules)
    return await company.permissions()


@app.get("/api/sessions")
async def sessions(company: Own) -> list:
    return await company.session_records(100)


@app.get("/api/sessions/{session_id}")
async def session_detail(session_id: str, company: Own) -> dict:
    result = await company.session_record(session_id)
    if result is None:
        raise HTTPException(404, "Call not found")
    return result


@app.get("/api/engine")
async def engine(_: Developer) -> dict:
    return {
        "ready": models.ready and provider.configured,
        "models_ready": models.ready,
        "provider_ready": provider.configured,
        "model_error": models.error,
        "provider": settings.provider,
        "model": settings.model,
        "silence_ms": settings.silence_ms,
        "active_sessions": len(active),
        "language": settings.language,
        "languages": ["en-IN", "hi-IN", "hinglish"] if settings.provider == "sarvam" else ["en-IN"],
        "speech_backend": "sarvam" if settings.provider == "sarvam" else "local",
        "stt_model": settings.sarvam_stt_model if settings.provider == "sarvam" else "whisper",
        "tts_model": settings.sarvam_tts_model if settings.provider == "sarvam" else "piper",
        "endpointing": "energy threshold" if settings.provider == "sarvam" else "Silero VAD",
    }


@app.get("/api/operations")
async def operations(insights: Developer) -> dict:
    return await insights.operations_report()


@app.get("/api/analytics")
async def analytics(insights: Developer) -> dict:
    return await insights.analytics()


@app.get("/api/usage")
async def usage(insights: Developer, days: int = Query(default=30, ge=1, le=90)) -> dict:
    return await insights.usage_report(days)


@app.websocket("/ws")
async def websocket(websocket: WebSocket) -> None:
    if (
        websocket.headers.get("origin") not in settings.origins
        or not websocket.client
        or websocket.client.host not in ("127.0.0.1", "::1", "testclient")
        or len(active) >= settings.max_sessions
    ):
        await websocket.close(code=1008)
        return
    # Reserve before the first await so concurrent handshakes cannot exceed the limit.
    reservation = secrets.token_hex(16)
    active.add(reservation)
    try:
        await websocket.accept()
        await run_session(websocket)
    except (WebSocketDisconnect, RuntimeError):
        pass  # The browser left while the session was being prepared.
    except Exception:
        logger.exception("Voice session could not start")
        with contextlib.suppress(Exception):
            await websocket.send_json({"type": "error", "message": "The call could not start"})
            await websocket.close(code=1011)
    finally:
        active.discard(reservation)


Send = Callable[[dict], Awaitable[None]]


async def run_session(websocket: WebSocket) -> None:
    if not models.ready or not provider.configured:
        await websocket.send_json(
            {"type": "error", "message": "The helper is not set up yet", "code": "not_ready"}
        )
        await websocket.close(code=1013)
        return
    send_lock = asyncio.Lock()

    async def send(data: dict) -> None:
        async with send_lock:
            await asyncio.wait_for(websocket.send_json(data), 5)

    async def refuse(code: str, message: str) -> None:
        await send({"type": "error", "message": message, "code": code})
        await websocket.close(code=1008)

    language = websocket.query_params.get("language", settings.language)
    if language not in (
        ("en-IN", "hi-IN", "hinglish") if settings.provider == "sarvam" else ("en-IN",)
    ):
        await websocket.close(code=1008, reason="Unsupported session language")
        return
    company = await store.linked("call", websocket.query_params.get("company", ""))
    if company is None:
        await websocket.close(code=1008, reason="Unknown company")
        return
    try:
        hello = await asyncio.wait_for(websocket.receive_text(), timeout=10)
        caller = Caller.model_validate_json(hello[:1000])
        # Only the playground may call without a phone number.
        signed_in = await signed_in_company(access.read(websocket.cookies.get(COOKIE, "")))
        inside = bool(signed_in and signed_in.id == company.id)
        developer = settings.developer_mode and inside
        trusted = bool(inside and signed_in and not signed_in.viewer)
        if not caller.phone and not developer:
            raise ValueError("Phone missing")
    except (ValueError, TimeoutError, KeyError):
        await send({"type": "error", "message": "Name and phone are needed", "code": "caller"})
        await websocket.close(code=1008)
        return
    # An admin's own calls are not counted per address, but they use the same daily minutes.
    who = None if trusted else visitor(websocket.headers, settings)
    if who and not visitor_limit.allow(who, settings.calls_per_visitor):
        await refuse("visitor_limit", "Too many calls from this connection. Try again in an hour")
        return
    minutes = DailyMinutes(store)
    booked = await minutes.book(settings.session_seconds, settings.daily_call_minutes)
    if booked is None:
        if who:
            visitor_limit.give_back(who)
        await refuse("daily_limit", "The calls for today are used up. Try again tomorrow")
        return
    day, allowed = booked
    begun = time.monotonic()
    try:
        await converse(websocket, send, company, language, caller, allowed)
    finally:
        await asyncio.shield(minutes.give_back(day, allowed - (time.monotonic() - begun)))


async def converse(
    websocket: WebSocket,
    send: Send,
    company: Company,
    language: str,
    caller: Caller,
    allowed: float,
) -> None:
    session = Session(
        settings,
        company,
        models,
        provider,
        send,
        language=language,
        caller={"name": caller.name, "phone": caller.phone},
    )
    queue: asyncio.Queue[bytes | dict[str, Any]] = asyncio.Queue(maxsize=32)
    start = time.monotonic()
    frames = 0
    controls = 0
    control_window = start

    async def receive() -> None:
        nonlocal frames, controls, control_window
        while True:
            message = await asyncio.wait_for(websocket.receive(), timeout=30)
            if message["type"] == "websocket.disconnect":
                raise WebSocketDisconnect()
            if message.get("bytes") is not None:
                data = message["bytes"]
                frames += 1
                if len(data) > 1036 or frames > 64 + (time.monotonic() - start) * 40:
                    raise ValueError("Audio frame limit exceeded")
                queue.put_nowait(data)
            else:
                raw = message.get("text", "")
                if len(raw) > 4096:
                    raise ValueError("Message too large")
                if time.monotonic() - control_window > 1:
                    control_window, controls = time.monotonic(), 0
                controls += 1
                if controls > 100:
                    raise ValueError("Control rate exceeded")
                data = json.loads(raw)
                if not isinstance(data, dict):
                    raise ValueError("Expected JSON object")
                # Playback acks bypass audio backlog to release response backpressure.
                if data.get("type") in ("played", "playback_started", "playback_stopped"):
                    await session.acknowledgment(data)
                elif data.get("type") == "ping":
                    await send({"type": "pong"})
                elif data.get("type") == "end":
                    return
                else:
                    queue.put_nowait(data)

    async def consume() -> None:
        while True:
            data = await queue.get()
            if isinstance(data, bytes):
                await session.audio(data)
            elif data.get("type") == "text":
                text = data.get("text", "")
                if not isinstance(text, str) or not 1 <= len(text) <= 1000:
                    raise ValueError("Text length must be 1 to 1000")
                await session.text(text)
            elif data.get("type") == "confirm":
                draft = data.get("draft_id")
                if not isinstance(draft, str) or draft != session.tools.active_draft:
                    raise ValueError("Confirm the active draft only")
                await session.text("confirm ticket", draft_id=draft)
            else:
                raise ValueError("Unknown control type")

    tasks: list[asyncio.Task] = []
    close_code = 1000
    try:
        await session.start()
        await session.greet()
        tasks = [asyncio.create_task(receive()), asyncio.create_task(consume())]
        done, _ = await asyncio.wait(tasks, timeout=allowed, return_when=asyncio.FIRST_COMPLETED)
        for task in done:
            task.result()
        if not done:
            await send(
                {
                    "type": "error",
                    "code": "time_limit",
                    "message": "This call reached its time limit. Start a new one to continue.",
                }
            )
    except (WebSocketDisconnect, RuntimeError):
        pass
    except (ValueError, json.JSONDecodeError, asyncio.QueueFull, TimeoutError):
        with contextlib.suppress(Exception):
            await send(
                {
                    "type": "error",
                    "message": "Connection limit or protocol error. Start a new call.",
                }
            )
    except Exception:
        # Storage or inference faults must not look like a normal hang-up.
        logger.exception("Voice session %s failed", session.id)
        close_code = 1011
    finally:
        session.closed = True
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        try:
            await session.close()
        except Exception:
            logger.exception("Voice session %s could not be finalized", session.id)
        with contextlib.suppress(Exception):
            await websocket.close(code=close_code)
