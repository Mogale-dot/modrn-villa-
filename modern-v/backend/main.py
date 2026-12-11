"""FastAPI entry point for the Modern Villa backend."""

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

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
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    # Permit local dev servers on localhost/127.0.0.1 even if they choose another port.
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "Authorization"],
)

app.include_router(quote_router, prefix="/api")
app.include_router(contact_router, prefix="/api")
app.include_router(dashboard_auth_router, prefix="/api")
app.include_router(dashboard_enquiries_router, prefix="/api")


@app.get("/health")
def health_check():
    return {"status": "ok"}
