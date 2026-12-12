"""Supabase Auth login route for the owner dashboard."""

import logging
import hmac
import secrets
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import EmailStr, Field
from supabase_auth.errors import AuthApiError

from security import rate_limit
from inputValidation import StrictInputModel
from supabaseClient import create_auth_client, get_setting

router = APIRouter(tags=["dashboard auth"])
logger = logging.getLogger(__name__)

CSRF_COOKIE = "mv_csrf"


def cookie_options() -> dict:
    secure_setting = get_setting("COOKIE_SECURE")
    production = (get_setting("APP_ENV") or "development").lower() == "production"
    secure = production or (secure_setting or "false").lower() == "true"
    same_site = (get_setting("COOKIE_SAMESITE") or "lax").lower()
    if same_site not in {"lax", "strict", "none"}:
        same_site = "lax"
    if same_site == "none":
        secure = True
    prefix = "__Host-" if secure else ""
    return {
        "secure": secure,
        "httponly": True,
        "samesite": same_site,
        "path": "/",
        "access_name": f"{prefix}mv_access",
        "refresh_name": f"{prefix}mv_refresh",
    }


def csrf_cookie_name() -> str:
    return "mv_csrf"


def check_request_origin(request: Request, *, required: bool = False) -> None:
    origin = request.headers.get("origin")
    if required and not origin:
        raise HTTPException(status_code=403, detail="Request origin is required")
    allowed = {
        item.strip().rstrip("/")
        for item in (get_setting("WEB_ORIGINS") or "http://localhost:5500").split(",")
        if item.strip()
    }
    # Permit common local development origins; production must use WEB_ORIGINS.
    local_development_origin = (get_setting("APP_ENV") or "development").lower() != "production" and origin and (
        origin.startswith("http://localhost:") or origin.startswith("http://127.0.0.1:")
    )
    if origin and origin.rstrip("/") not in allowed and not local_development_origin:
        raise HTTPException(status_code=403, detail="Request origin is not allowed")


def require_csrf(request: Request) -> None:
    check_request_origin(request)
    cookie_value = request.cookies.get(csrf_cookie_name(), "")
    header_value = request.headers.get("x-csrf-token", "")
    if not cookie_value or not header_value or not hmac.compare_digest(cookie_value, header_value):
        raise HTTPException(status_code=403, detail="Invalid CSRF token")


def clear_session_cookies(response: Response) -> None:
    options = cookie_options()
    for name in (options["access_name"], options["refresh_name"], CSRF_COOKIE):
        response.delete_cookie(name, path="/", secure=options["secure"], httponly=name != CSRF_COOKIE, samesite=options["samesite"])


def set_session_cookies(response: Response, result) -> None:
    if not result.session or not result.user:
        raise HTTPException(status_code=401, detail="Your session is no longer valid")
    options = cookie_options()
    lifetime = max(60, int(result.session.expires_in or 3600))
    response.set_cookie(options["access_name"], result.session.access_token, max_age=lifetime, secure=options["secure"], httponly=True, samesite=options["samesite"], path="/")
    # Supabase refresh tokens rotate; keep the new value only in an HttpOnly cookie.
    response.set_cookie(options["refresh_name"], result.session.refresh_token, max_age=60 * 60 * 24 * 30, secure=options["secure"], httponly=True, samesite=options["samesite"], path="/")
    response.set_cookie(CSRF_COOKIE, secrets.token_urlsafe(32), max_age=60 * 60 * 24 * 30, secure=options["secure"], httponly=False, samesite=options["samesite"], path="/")


class DashboardLoginRequest(StrictInputModel):
    email: EmailStr = Field(max_length=254)
    password: str = Field(min_length=1, max_length=128)


class DashboardPasswordResetRequest(StrictInputModel):
    email: EmailStr = Field(max_length=254)


class DashboardPasswordUpdateRequest(StrictInputModel):
    access_token: str = Field(min_length=1, max_length=8192)
    refresh_token: str = Field(min_length=1, max_length=8192)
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
    return {"expires_in": result.session.expires_in}


@router.post(
    "/dashboard/login",
    dependencies=[Depends(rate_limit(limit=3, window_seconds=10 * 60))],
)
def dashboard_login(credentials: DashboardLoginRequest, request: Request, response: Response):
    check_request_origin(request, required=True)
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
        raise HTTPException(status_code=401, detail="Email or password is incorrect") from exc
    except Exception as exc:
        logger.exception("Supabase dashboard authentication request failed")
        raise HTTPException(status_code=502, detail="Could not contact the authentication service") from exc

    if not result.session or not result.user:
        raise HTTPException(status_code=401, detail="Email or password is incorrect")

    if not result.user.email or result.user.email.lower() not in allowed_emails:
        raise HTTPException(status_code=401, detail="Email or password is incorrect")

    set_session_cookies(response, result)
    return session_response(result)


@router.post("/dashboard/refresh")
def dashboard_refresh(request: Request, response: Response):
    require_csrf(request)
    if not allowed_dashboard_emails():
        raise HTTPException(status_code=503, detail="Dashboard access has not been configured")

    refresh_token = request.cookies.get(cookie_options()["refresh_name"])
    if not refresh_token:
        raise HTTPException(status_code=401, detail="Your session has expired. Sign in again.")

    try:
        result = create_auth_client().auth.refresh_session(refresh_token)
    except AuthApiError as exc:
        raise HTTPException(status_code=401, detail="Your session has expired. Sign in again.") from exc
    except Exception as exc:
        logger.exception("Supabase dashboard session refresh failed")
        raise HTTPException(status_code=502, detail="Could not refresh your session") from exc

    set_session_cookies(response, result)
    return session_response(result)


@router.post("/dashboard/logout")
def dashboard_logout(request: Request, response: Response):
    require_csrf(request)
    options = cookie_options()
    access_token = request.cookies.get(options["access_name"])
    refresh_token = request.cookies.get(options["refresh_name"])
    if access_token and refresh_token:
        try:
            auth = create_auth_client()
            auth.auth.set_session(access_token, refresh_token)
            auth.auth.sign_out()
        except Exception:
            logger.exception("Could not revoke dashboard session during sign-out")
    clear_session_cookies(response)
    return {"message": "Signed out"}


@router.get("/dashboard/session")
def dashboard_session(request: Request):
    token = request.cookies.get(cookie_options()["access_name"])
    if not token:
        raise HTTPException(status_code=401, detail="Sign in to access enquiries")
    try:
        user = create_auth_client().auth.get_user(token).user
    except AuthApiError as exc:
        raise HTTPException(status_code=401, detail="Your session is invalid or expired") from exc
    if not user or not user.email or user.email.lower() not in allowed_dashboard_emails():
        raise HTTPException(status_code=403, detail="This account cannot access the dashboard")
    return {"authenticated": True}


@router.post("/dashboard/password-reset")
def dashboard_password_reset(credentials: DashboardPasswordResetRequest, request: Request):
    """Send a recovery link only for configured dashboard accounts."""
    check_request_origin(request, required=True)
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
def dashboard_password_update(credentials: DashboardPasswordUpdateRequest, request: Request):
    """Accept a recovery session, check its owner, and update the password."""
    check_request_origin(request, required=True)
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


def require_dashboard_admin(request: Request):
    """Validate the HttpOnly access cookie with Supabase and enforce the allowlist."""
    check_request_origin(request)
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        require_csrf(request)
    token = request.cookies.get(cookie_options()["access_name"])
    if not token:
        raise HTTPException(status_code=401, detail="Sign in to access enquiries")

    allowed_emails = {
        address.strip().lower()
        for address in (get_setting("DASHBOARD_ALLOWED_EMAILS") or "").split(",")
        if address.strip()
    }
    if not allowed_emails:
        raise HTTPException(status_code=503, detail="Dashboard access has not been configured")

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
