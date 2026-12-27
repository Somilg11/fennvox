"""Innermost HTTP middleware: bounded bodies, private responses and JSON failures.

Unhandled errors are answered here rather than by Starlette's outermost handler. That
handler sits outside CORS, so the browser would report a crash as an unreachable backend.
"""

import logging

from fastapi import HTTPException
from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

logger = logging.getLogger("fennvox.http")

# A list of 1,000 machines with a description each can reach about 2 MB of Devanagari.
MAX_BODY_BYTES = 2 * 1024 * 1024
# A manual is a file. Only this address accepts one, and only from a signed-in admin.
LARGE_BODIES = {"/api/machines/manual": 10 * 1024 * 1024}
PRIVATE_HEADERS = {
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Cross-Origin-Resource-Policy": "same-site",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
}


class HttpGuard:
    def __init__(self, app: ASGIApp, max_body: int = MAX_BODY_BYTES) -> None:
        self.app = app
        self.max_body = max_body

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        limit = max(self.max_body, LARGE_BODIES.get(scope["path"], 0))
        started = False
        received = 0

        async def guarded_send(message: Message) -> None:
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
                MutableHeaders(scope=message).update(PRIVATE_HEADERS)
            await send(message)

        async def bounded_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                # Content-Length can be absent or wrong, so the stream is counted as well.
                if received > limit:
                    raise HTTPException(413, "Request body is too large")
            return message

        declared = Headers(scope=scope).get("content-length", "0")
        if not declared.isdecimal() or int(declared[:20]) > limit:
            response = JSONResponse({"detail": "Request body is too large"}, 413)
            await response(scope, receive, guarded_send)
            return
        try:
            await self.app(scope, bounded_receive, guarded_send)
        except Exception:
            logger.exception("Unhandled error in %s %s", scope["method"], scope["path"])
            if started:
                raise
            response = JSONResponse({"detail": "Internal server error"}, 500)
            await response(scope, receive, guarded_send)
