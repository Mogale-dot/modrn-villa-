"""Supabase Auth login route for the owner dashboard."""

import logging
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, EmailStr, Field
from supabase_auth.errors import AuthApiError

from supabaseClient import create_auth_client, get_setting

router = APIRouter(tags=["dashboard auth"])
logger = logging.getLogger(__name__)


class DashboardLoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


@router.post("/dashboard/login")
def dashboard_login(credentials: DashboardLoginRequest):
    allowed_emails = {
        address.strip().lower()
        for address in (get_setting("DASHBOARD_ALLOWED_EMAILS") or "").split(",")
        if address.strip()
    }
    if not allowed_emails:
        raise HTTPException(status_code=503, detail="Dashboard access has not been configured")

    try:
        auth = create_auth_client()
        result = auth.auth.sign_in_with_password(
            {"email": str(credentials.email), "password": credentials.password}
        )
    except AuthApiError as exc:
        # Use the same response for an unknown email and an incorrect password.
        raise HTTPException(status_code=401, detail="Email or password is incorrect") from exc
    except Exception as exc:
        logger.exception("Supabase dashboard authentication request failed")
        raise HTTPException(status_code=502, detail="Could not contact the authentication service") from exc

    if not result.session or not result.user:
        raise HTTPException(status_code=401, detail="Email or password is incorrect")

    if not result.user.email or result.user.email.lower() not in allowed_emails:
        raise HTTPException(status_code=401, detail="Email or password is incorrect")

    return {
        "access_token": result.session.access_token,
        "expires_in": result.session.expires_in,
        "user": {"id": str(result.user.id), "email": result.user.email},
    }


def require_dashboard_admin(authorization: str | None = Header(default=None)):
    """Validate the bearer token with Supabase and enforce the email allowlist."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Sign in to access enquiries")

    allowed_emails = {
        address.strip().lower()
        for address in (get_setting("DASHBOARD_ALLOWED_EMAILS") or "").split(",")
        if address.strip()
    }
    if not allowed_emails:
        raise HTTPException(status_code=503, detail="Dashboard access has not been configured")

    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Sign in to access enquiries")

    try:
        result = create_auth_client().auth.get_user(token)
    except AuthApiError as exc:
        raise HTTPException(status_code=401, detail="Your session is invalid or expired") from exc
    except Exception as exc:
        logger.exception("Could not validate dashboard session")
        raise HTTPException(status_code=502, detail="Could not validate your session") from exc

    user = result.user
    if not user or not user.email or user.email.lower() not in allowed_emails:
        raise HTTPException(status_code=403, detail="This account cannot access the dashboard")
    return user
