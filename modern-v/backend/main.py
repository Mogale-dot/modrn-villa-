"""FastAPI entry point for the Modern Villa backend."""

import os
import re

from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from starlette.requests import Request

from contact import router as contact_router
from dashboardEnquiries import router as dashboard_enquiries_router
from dashboardLogin import router as dashboard_auth_router
from qoute import router as quote_router

app = FastAPI(title="Modern Villa API", version="1.0.0")

allowed_origins = [
    origin.strip()
    for origin in os.getenv("WEB_ORIGINS", "http://localhost:5500").split(",")
    if origin.strip()
]
local_origin = re.compile(r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$")
is_production = (os.getenv("APP_ENV") or "development").lower() == "production"
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    # Permit local dev servers on localhost/127.0.0.1 even if they choose another port.
    allow_origin_regex=None if is_production else local_origin.pattern,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "X-CSRF-Token"],
    allow_credentials=True,
)


@app.middleware("http")
async def security_headers_and_origin_check(request: Request, call_next):
    content_length = request.headers.get("content-length")
    if content_length and content_length.isdigit() and int(content_length) > 65_536:
        return JSONResponse(status_code=413, content={"detail": "Request body is too large"})

    is_dashboard_api = request.url.path.startswith("/api/dashboard/") or request.url.path.startswith("/api/enquiries")
    if is_dashboard_api and request.method in {"POST", "PATCH", "PUT", "DELETE"}:
        origin = request.headers.get("origin")
        local_dev_origin = not is_production and bool(origin and local_origin.fullmatch(origin))
        if not origin or (origin not in allowed_origins and not local_dev_origin):
            return JSONResponse(status_code=403, content={"detail": "Request origin is not allowed"})

    response = await call_next(request)
    if request.url.path.startswith("/api/") or request.url.path == "/health":
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
        if is_production:
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response

app.include_router(quote_router, prefix="/api")
app.include_router(contact_router, prefix="/api")
app.include_router(dashboard_auth_router, prefix="/api")
app.include_router(dashboard_enquiries_router, prefix="/api")


@app.get("/health")
def health_check():
    return {"status": "ok"}
