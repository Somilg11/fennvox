import asyncio
import contextlib
import json
import logging
import secrets
import time
from collections import Counter
from collections.abc import Mapping
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.websockets import WebSocketDisconnect

from .agent_assets import AgentProfile, BuilderRequest, build_agent, groq_key
from .config import Settings
from .engine import Session
from .http_guard import HttpGuard
from .models import Models
from .policy import PolicyUpdate
from .provider import Provider
from .store import Store

logger = logging.getLogger("fennvox.app")
settings = Settings()
store = Store(settings.database)
models = Models(settings)
provider = Provider(settings)
access_token = secrets.token_urlsafe(32)
active: set[str] = set()
authoring_lock = asyncio.Lock()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await store.initialize()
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
    allow_origins=[settings.origin],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type"],
)


def local(request: Request) -> None:
    if not request.client or request.client.host not in ("127.0.0.1", "::1", "testclient"):
        raise HTTPException(403, "Local laptop access only")


def has_access(cookies: Mapping[str, str]) -> bool:
    # Compare bytes: compare_digest raises TypeError for non-ASCII strings.
    supplied = cookies.get("fennvox_access", "").encode("utf-8", "surrogateescape")
    return secrets.compare_digest(supplied, access_token.encode())


def authorize(request: Request) -> None:
    local(request)
    if not has_access(request.cookies):
        raise HTTPException(401, "Open the local playground first")


def same_origin(request: Request) -> None:
    if request.headers.get("origin") != settings.origin:
        raise HTTPException(403, "Invalid origin")


@app.post("/api/bootstrap", dependencies=[Depends(local), Depends(same_origin)])
async def bootstrap(response: Response) -> dict:
    response.set_cookie(
        "fennvox_access",
        access_token,
        httponly=True,
        samesite="strict",
        secure=settings.origin.startswith("https://"),
        max_age=3600,
        path="/",
    )
    return {"ok": True}


@app.get("/api/health", dependencies=[Depends(authorize)])
async def health() -> dict:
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


@app.get("/api/usage", dependencies=[Depends(authorize)])
async def usage(days: int = Query(default=30, ge=1, le=90)) -> dict:
    return await store.usage_report(days)


@app.get("/api/permissions", dependencies=[Depends(authorize)])
async def permissions() -> dict:
    return await store.permissions()


@app.patch("/api/permissions", dependencies=[Depends(authorize), Depends(same_origin)])
async def update_permissions(change: PolicyUpdate) -> dict:
    await store.update_permissions(change.rules)
    return await store.permissions()


@app.get("/api/assets", dependencies=[Depends(authorize)])
async def assets() -> list:
    return await store.query("SELECT * FROM assets ORDER BY asset_id")


@app.get("/api/agent-assets", dependencies=[Depends(authorize)])
async def agent_assets() -> dict:
    return {"assets": await store.agent_assets(), "builder_ready": bool(groq_key())}


@app.post("/api/agent-assets/generate", dependencies=[Depends(authorize), Depends(same_origin)])
async def generate_agent_asset(body: BuilderRequest) -> dict:
    if not groq_key():
        raise HTTPException(503, "Add GROQ_API_KEY to the server environment")
    if authoring_lock.locked():
        raise HTTPException(429, "An asset is already being generated")
    try:
        async with authoring_lock:
            draft = await build_agent(
                body.descriptions,
                settings.asset_builder_model,
                questions_history=body.questions_history,
                base_profile=body.base_profile.model_dump() if body.base_profile else None,
            )
            return draft.model_dump()
    except Exception as exc:
        logger.warning("Agent authoring failed: %s", type(exc).__name__)
        raise HTTPException(
            502, f"Groq could not generate a valid draft ({type(exc).__name__})"
        ) from None


@app.post("/api/agent-assets", dependencies=[Depends(authorize), Depends(same_origin)])
async def create_agent_asset(body: AgentProfile) -> dict:
    try:
        return await store.save_agent_asset(body.model_dump())
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from None


@app.patch("/api/agent-assets/{asset_id}", dependencies=[Depends(authorize), Depends(same_origin)])
async def update_agent_asset(asset_id: str, body: AgentProfile) -> dict:
    try:
        return await store.save_agent_asset(body.model_dump(), asset_id)
    except ValueError:
        raise HTTPException(404, "Editable agent asset not found") from None


@app.delete("/api/agent-assets/{asset_id}", dependencies=[Depends(authorize), Depends(same_origin)])
async def delete_agent_asset(asset_id: str) -> dict:
    if not await store.delete_agent_asset(asset_id):
        raise HTTPException(404, "Deletable agent asset not found")
    return {"deleted": asset_id}


@app.get("/api/sessions", dependencies=[Depends(authorize)])
async def sessions() -> list:
    return await store.session_records(100)


@app.get("/api/sessions/{session_id}", dependencies=[Depends(authorize)])
async def session_detail(session_id: str) -> dict:
    result = await store.session_record(session_id)
    if result is None:
        raise HTTPException(404, "Session not found")
    return result


@app.get("/api/operations", dependencies=[Depends(authorize)])
async def operations() -> dict:
    return await store.operations_report()


@app.get("/api/analytics", dependencies=[Depends(authorize)])
async def analytics() -> dict:
    events = await store.query("SELECT kind,data,at FROM events ORDER BY id DESC LIMIT 10000")
    parsed = [(e["kind"], json.loads(e["data"])) for e in events]
    turns = [data for kind, data in parsed if kind == "turn"]
    tools = [data for kind, data in parsed if kind == "tool"]
    count = await store.query("SELECT count(*) AS n FROM sessions")
    tickets = await store.query("SELECT count(*) AS n FROM tickets")
    today = datetime.now(UTC).date()
    days = [(today - timedelta(days=index)).isoformat() for index in reversed(range(14))]
    activity = Counter(
        (event["at"][:10], json.loads(event["data"])["name"])
        for event in events
        if event["kind"] == "tool" and event["at"][:10] in days
    )
    daily_sessions = await store.query(
        "SELECT substr(started,1,10) AS day,count(*) AS count FROM sessions "
        "WHERE substr(started,1,10)>=? GROUP BY day ORDER BY day",
        (days[0],),
    )
    return {
        "conversations": count[0]["n"],
        "tickets": tickets[0]["n"],
        "interruptions": sum(kind == "interruption" for kind, _ in parsed),
        "tokens": {
            key: sum(t.get("tokens", {}).get(key, 0) for t in turns) for key in ("input", "output")
        },
        "turns": turns,
        "activity_days": days,
        "tool_activity": [
            {"day": day, "name": name, "count": amount}
            for (day, name), amount in sorted(activity.items())
        ],
        "daily_sessions": daily_sessions,
        "tool_outcomes": {
            "success": sum(bool(t["ok"]) for t in tools),
            "failure": sum(not t["ok"] for t in tools),
        },
        "playback_stops": [d for k, d in parsed if k == "playback_stop"],
        "state_time": {
            state: sum(
                data.get("ms", 0)
                for kind, data in parsed
                if kind == "state_interval" and data.get("state") == state
            )
            for state in (
                "listening",
                "transcribing",
                "thinking",
                "speaking",
                "interrupted",
                "error",
            )
        },
        "permissions": await store.permissions(),
        "window": "Most recent 10,000 events; lifetime conversation and ticket counts",
    }


@app.websocket("/ws")
async def websocket(websocket: WebSocket) -> None:
    if (
        websocket.headers.get("origin") != settings.origin
        or not websocket.client
        or websocket.client.host not in ("127.0.0.1", "::1", "testclient")
        or not has_access(websocket.cookies)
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
            await websocket.send_json(
                {"type": "error", "message": "The session could not start. Check the backend log."}
            )
            await websocket.close(code=1011)
    finally:
        active.discard(reservation)


async def run_session(websocket: WebSocket) -> None:
    if not models.ready or not provider.configured:
        await websocket.send_json(
            {"type": "error", "message": models.error or "Configure provider API key first"}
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
    asset_id = websocket.query_params.get("agent_asset", "warehouse")
    agent_asset = await store.agent_asset(asset_id) if len(asset_id) <= 64 else None
    if agent_asset is None:
        await websocket.close(code=1008, reason="Agent asset not found")
        return
    session = Session(
        settings, store, models, provider, send, language=language, agent_asset=agent_asset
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
                    "message": f"This session reached its {minutes}-minute limit. "
                    "Start a new one to continue; the transcript is in Session history.",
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
