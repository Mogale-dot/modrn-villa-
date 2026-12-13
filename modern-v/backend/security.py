"""Small single-process request limits for public and authentication endpoints."""

import math
import threading
import time
from collections import deque

from fastapi import HTTPException, Request
from starlette.responses import JSONResponse

_lock = threading.Lock()
_requests: dict[tuple[str, str], deque[float]] = {}
_checks = 0


class _RequestBodyTooLarge(Exception):
    pass


class RequestBodyLimitMiddleware:
    """Reject oversized request bodies, including requests without Content-Length."""

    def __init__(self, app, *, max_body_bytes: int):
        self.app = app
        self.max_body_bytes = max_body_bytes

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        content_length = next(
            (value for name, value in scope.get("headers", []) if name.lower() == b"content-length"),
            None,
        )
        if content_length is not None:
            try:
                if int(content_length) > self.max_body_bytes:
                    await JSONResponse(
                        status_code=413,
                        content={"detail": "Request body is too large"},
                    )(scope, receive, send)
                    return
            except ValueError:
                pass

        received_bytes = 0

        async def receive_limited():
            nonlocal received_bytes
            message = await receive()
            if message["type"] == "http.request":
                received_bytes += len(message.get("body", b""))
                if received_bytes > self.max_body_bytes:
                    raise _RequestBodyTooLarge
            return message

        try:
            await self.app(scope, receive_limited, send)
        except _RequestBodyTooLarge:
            await JSONResponse(
                status_code=413,
                content={"detail": "Request body is too large"},
            )(scope, receive, send)


def rate_limit(*, limit: int, window_seconds: int):
    async def check(request: Request):
        global _checks
        now = time.monotonic()
        client_ip = request.client.host if request.client else "unknown"
        key = (request.url.path, client_ip)
        cutoff = now - window_seconds

        with _lock:
            bucket = _requests.setdefault(key, deque())
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                retry_after = max(1, math.ceil(window_seconds - (now - bucket[0])))
                raise HTTPException(
                    status_code=429,
                    detail="Too many requests. Please wait and try again.",
                    headers={"Retry-After": str(retry_after)},
                )
            bucket.append(now)
            _checks += 1
            if _checks % 500 == 0:
                for stale_key in [
                    entry_key for entry_key, entries in _requests.items()
                    if not entries or entries[-1] <= cutoff
                ]:
                    _requests.pop(stale_key, None)

    return check
