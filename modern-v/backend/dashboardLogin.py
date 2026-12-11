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


class DashboardRefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=1)


class DashboardPasswordResetRequest(BaseModel):
    email: EmailStr


class DashboardPasswordUpdateRequest(BaseModel):
    access_token: str = Field(min_length=1)
    refresh_token: str = Field(min_length=1)
    password: str = Field(min_length=8, max_length=128)


def allowed_dashboard_emails() -> set[str]:
    return {
        address.strip().lower()
        for address in (get_setting("DASHBOARD_ALLOWED_EMAILS") or "").split(",")
        if address.strip()
    }


def session_response(result):
    if not result.session or not result.user:
        raise HTTPException(status_code=401, detail="Your session is no longer valid")
    if not result.user.email or result.user.email.lower() not in allowed_dashboard_emails():
        raise HTTPException(status_code=401, detail="Email or password is incorrect")
    return {
        "access_token": result.session.access_token,
        "refresh_token": result.session.refresh_token,
        "expires_in": result.session.expires_in,
        "user": {"id": str(result.user.id), "email": result.user.email},
    }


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

    return session_response(result)


@router.post("/dashboard/refresh")
def dashboard_refresh(credentials: DashboardRefreshRequest):
    if not allowed_dashboard_emails():
        raise HTTPException(status_code=503, detail="Dashboard access has not been configured")

    try:
        result = create_auth_client().auth.refresh_session(credentials.refresh_token)
    except AuthApiError as exc:
        raise HTTPException(status_code=401, detail="Your session has expired. Sign in again.") from exc
    except Exception as exc:
        logger.exception("Supabase dashboard session refresh failed")
        raise HTTPException(status_code=502, detail="Could not refresh your session") from exc

    return session_response(result)


@router.post("/dashboard/password-reset")
def dashboard_password_reset(credentials: DashboardPasswordResetRequest):
    """Send a recovery link only for configured dashboard accounts."""
    allowed_emails = allowed_dashboard_emails()
    if not allowed_emails:
        raise HTTPException(status_code=503, detail="Dashboard access has not been configured")

    reset_url = get_setting("DASHBOARD_PASSWORD_RESET_URL")
    if not reset_url:
        raise HTTPException(status_code=503, detail="Password recovery has not been configured")

    # Always return the same message, including for addresses outside the allowlist.
    if str(credentials.email).lower() in allowed_emails:
        try:
            create_auth_client().auth.reset_password_email(
                str(credentials.email), options={"redirect_to": reset_url}
            )
        except Exception:
            # Do not reveal account existence or provider details to the requester.
            logger.exception("Supabase dashboard password recovery request failed")

    return {"message": "If that account is eligible, password reset instructions will be sent."}


@router.post("/dashboard/password-update")
def dashboard_password_update(credentials: DashboardPasswordUpdateRequest):
    """Accept a recovery session, check its owner, and update the password."""
    if not allowed_dashboard_emails():
        raise HTTPException(status_code=503, detail="Dashboard access has not been configured")

    try:
        auth = create_auth_client()
        auth.auth.set_session(credentials.access_token, credentials.refresh_token)
        result = auth.auth.get_user(credentials.access_token)
        user = result.user
        if not user or not user.email or user.email.lower() not in allowed_dashboard_emails():
            raise HTTPException(status_code=403, detail="This account cannot access the dashboard")
        auth.auth.update_user({"password": credentials.password})
    except HTTPException:
        raise
    except AuthApiError as exc:
        raise HTTPException(status_code=401, detail="The password reset link is invalid or expired. Request a new one.") from exc
    except Exception as exc:
        logger.exception("Supabase dashboard password update failed")
        raise HTTPException(status_code=502, detail="Could not update your password") from exc

    return {"message": "Password updated. Sign in with your new password."}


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
