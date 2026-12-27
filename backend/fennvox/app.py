import asyncio
import contextlib
import json
import logging
import secrets
import time
from contextlib import asynccontextmanager
from typing import Annotated, Any, Literal

from fastapi import Depends, FastAPI, HTTPException, Request, Response, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.websockets import WebSocketDisconnect

from .access import (
    COOKIE,
    LIFETIME,
    Access,
    Admin,
    Limiter,
    hash_password,
    password_matches,
)
from .company import Company
from .config import Settings
from .engine import Session
from .http_guard import HttpGuard
from .models import Models
from .policy import PolicyUpdate
from .provider import Provider
from .store import Store, name_key

logger = logging.getLogger("fennvox.app")
settings = Settings()
store = Store(settings.database)
models = Models(settings)
provider = Provider(settings)
access: Access
limiter = Limiter()
active: set[str] = set()


@asynccontextmanager
async def lifespan(app: FastAPI):
    global access
    await store.initialize()
    access = Access(await store.saved_secret("access_secret"))
    load_task = asyncio.create_task(asyncio.to_thread(models.load))
    yield
    load_task.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await load_task
    models.close()
    if speech := getattr(models, "speech", None):
        await speech.client.aclose()
    await provider.client.close()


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
    return found


async def own_company(found: Annotated[Admin, Depends(admin)]) -> Company:
    """The signed-in admin's company, and the only one their requests can reach."""
    company = await store.company(found.company)
    if company is None:
        raise HTTPException(401, "Sign in first")
    return company


async def linked_company(company_id: str) -> Company:
    company = await store.company(company_id)
    if company is None:
        raise HTTPException(404, "This link does not belong to any company")
    return company


SignedIn = Annotated[Admin, Depends(admin)]
Own = Annotated[Company, Depends(own_company)]
Linked = Annotated[Company, Depends(linked_company)]


def same_origin(request: Request) -> None:
    if request.headers.get("origin") not in settings.origins:
        raise HTTPException(403, "Invalid origin")


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class SignInRequest(Body):
    company: str = Field(min_length=2, max_length=60)
    name: str = Field(min_length=1, max_length=60)
    password: str = Field(min_length=1, max_length=200)


class SignUpRequest(SignInRequest):
    password: str = Field(min_length=8, max_length=200)


class FinishRequest(Body):
    note: str = Field(default="", max_length=300)


class MachineRequest(Body):
    asset_id: str = Field(min_length=2, max_length=20, pattern=r"^[A-Za-z0-9][A-Za-z0-9 -]*$")
    name: str = Field(min_length=2, max_length=60)
    location: str = Field(min_length=1, max_length=60)


class Caller(Body):
    """Sent once when a call opens. Kept out of the address so it never reaches a log."""

    type: Literal["hello"]
    name: str = Field(min_length=2, max_length=60)
    phone: str = Field(pattern=r"^\+?[0-9]{10,15}$")


def admit(request: Request, response: Response, company: Company, name: str) -> dict:
    response.set_cookie(
        COOKIE,
        access.issue(Admin(company.id, name)),
        httponly=True,
        samesite="strict",
        secure=request.headers.get("origin", "").startswith("https://"),
        max_age=LIFETIME,
        path="/",
    )
    return {"name": name, "company": {"id": company.id, "name": company.name}}


def slow_down(key: str) -> None:
    if not limiter.allow(key):
        raise HTTPException(429, "Too many attempts. Wait a minute, then try again")


@app.post("/api/sign-up", dependencies=[Depends(local), Depends(same_origin)])
async def sign_up(body: SignUpRequest, request: Request, response: Response) -> dict:
    if not settings.allow_signup:
        raise HTTPException(403, "New companies are closed on this server")
    slow_down("sign-up")
    password = await asyncio.to_thread(hash_password, body.password)
    try:
        company = await store.add_company(body.company, password)
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from None
    return admit(request, response, company, body.name)


@app.post("/api/sign-in", dependencies=[Depends(local), Depends(same_origin)])
async def sign_in(body: SignInRequest, request: Request, response: Response) -> dict:
    key = f"sign-in:{name_key(body.company)}"
    slow_down(key)
    account = await store.account(body.company)
    saved = account["password"] if account else None
    if not await asyncio.to_thread(password_matches, body.password, saved) or not account:
        raise HTTPException(400, "Wrong company name or password")
    limiter.clear(key)
    return admit(request, response, store.bind(account["id"], account["name"]), body.name)


@app.post("/api/sign-out", dependencies=[Depends(local), Depends(same_origin)])
async def sign_out(response: Response) -> dict:
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}


@app.get("/api/me")
async def me(found: SignedIn, company: Own) -> dict:
    return {"name": found.name, "company": {"id": company.id, "name": company.name}}


@app.get("/api/health", dependencies=[Depends(local)])
async def health() -> dict:
    """Public, so it says whether a call can start and nothing about the setup behind it."""
    sarvam = settings.provider == "sarvam"
    return {
        "ready": models.ready and provider.configured,
        "busy": len(active) >= settings.max_sessions,
        "language": settings.language,
        "languages": ["en-IN", "hi-IN", "hinglish"] if sarvam else ["en-IN"],
        "speech_backend": "sarvam" if sarvam else "local",
    }


@app.get("/api/companies/{company_id}", dependencies=[Depends(local)])
async def public_company(company: Linked) -> dict:
    return {"name": company.name}


@app.get("/api/companies/{company_id}/board", dependencies=[Depends(local)])
async def public_board(company: Linked) -> dict:
    return await company.ticket_board()


@app.get("/api/board")
async def board(company: Own) -> dict:
    return await company.ticket_board(private=True)


@app.post("/api/tickets/{ticket_id}/done", dependencies=[Depends(same_origin)])
async def finish_ticket(ticket_id: str, body: FinishRequest, by: SignedIn, company: Own) -> dict:
    if not await company.finish_ticket(ticket_id, by.name, body.note):
        raise HTTPException(409, "This ticket is already done or no longer exists")
    return await company.ticket_board(private=True)


@app.post("/api/tickets/{ticket_id}/reopen", dependencies=[Depends(same_origin)])
async def reopen_ticket(ticket_id: str, company: Own) -> dict:
    if not await company.reopen_ticket(ticket_id):
        raise HTTPException(409, "This machine already has an open ticket")
    return await company.ticket_board(private=True)


@app.get("/api/machines")
async def machines(company: Own) -> list:
    return await company.machines()


@app.post("/api/machines", dependencies=[Depends(same_origin)])
async def add_machine(body: MachineRequest, company: Own) -> list:
    try:
        await company.add_machine(body.asset_id.upper(), body.name, body.location)
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from None
    return await company.machines()


@app.delete("/api/machines/{asset_id}", dependencies=[Depends(same_origin)])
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

    language = websocket.query_params.get("language", settings.language)
    if language not in (
        ("en-IN", "hi-IN", "hinglish") if settings.provider == "sarvam" else ("en-IN",)
    ):
        await websocket.close(code=1008, reason="Unsupported session language")
        return
    company = await store.company(websocket.query_params.get("company", ""))
    if company is None:
        await websocket.close(code=1008, reason="Unknown company")
        return
    try:
        hello = await asyncio.wait_for(websocket.receive_text(), timeout=10)
        caller = Caller.model_validate_json(hello[:1000])
    except (ValidationError, TimeoutError, KeyError):
        await send({"type": "error", "message": "Name and phone are needed", "code": "caller"})
        await websocket.close(code=1008)
        return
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
        tasks = [asyncio.create_task(receive()), asyncio.create_task(consume())]
        done, _ = await asyncio.wait(
            tasks, timeout=settings.session_seconds, return_when=asyncio.FIRST_COMPLETED
        )
        for task in done:
            task.result()
        if not done:
            minutes = settings.session_seconds // 60
            await send(
                {
                    "type": "error",
                    "code": "time_limit",
                    "message": f"This session reached its {minutes}-minute limit. "
                    "Start a new call to continue.",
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
