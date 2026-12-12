"""FastAPI entry point for the Modern Villa backend."""

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from contact import router as contact_router
from dashboardEnquiries import router as dashboard_enquiries_router
from dashboardLogin import router as dashboard_auth_router
from qoute import router as quote_router
from security import RequestBodyLimitMiddleware

app = FastAPI(title="Modern Villa API", version="1.0.0")
app.add_middleware(RequestBodyLimitMiddleware, max_body_bytes=32 * 1024)


@app.middleware("http")
async def add_security_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Cache-Control"] = "no-store"
    if os.getenv("APP_ENV", "development").lower() == "production":
        response.headers["Strict-Transport-Security"] = "max-age=31536000"
    return response

allowed_origins = [
    origin.strip()
    for origin in os.getenv("WEB_ORIGINS", "http://localhost:5500").split(",")
    if origin.strip()
]
is_production = os.getenv("APP_ENV", "development").lower() == "production"
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    # Permit arbitrary local dev server ports only outside production.
    allow_origin_regex=None if is_production else r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "X-CSRF-Token"],
    allow_credentials=True,
    expose_headers=["Retry-After"],
)

app.include_router(quote_router, prefix="/api")
app.include_router(contact_router, prefix="/api")
app.include_router(dashboard_auth_router, prefix="/api")
app.include_router(dashboard_enquiries_router, prefix="/api")


@app.get("/health")
def health_check():
    return {"status": "ok"}
