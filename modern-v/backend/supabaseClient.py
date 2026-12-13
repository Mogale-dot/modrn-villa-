"""Supabase client configuration, loaded from the backend .env file."""

import os
from functools import lru_cache
from pathlib import Path

from dotenv import dotenv_values, load_dotenv
from supabase import Client, create_client

ENV_FILE = Path(__file__).with_name(".env")
load_dotenv(ENV_FILE)


def get_setting(name: str) -> str | None:
    """Read a setting from the process environment, falling back to backend/.env."""
    return os.getenv(name) or dotenv_values(ENV_FILE).get(name)


@lru_cache(maxsize=1)
def get_supabase() -> Client:
    url = get_setting("SUPABASE_URL")
    key = get_setting("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        raise RuntimeError("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env")
    return create_client(url, key)


def create_auth_client() -> Client:
    """Create an isolated client for a dashboard password sign-in request."""
    url = get_setting("SUPABASE_URL")
    key = get_setting("SUPABASE_ANON_KEY")
    if not url or not key:
        raise RuntimeError("Set SUPABASE_URL and SUPABASE_ANON_KEY in backend/.env")
    # Keep each sign-in's in-memory auth state separate from other requests.
    return create_client(url, key)


if __name__ == "__main__":
    try:
        # A small read-only query checks both the connection and table access.
        get_supabase().table("enquiries").select("id").limit(1).execute()
        print("Supabase connection succeeded; public.enquiries is accessible.")
    except Exception as exc:
        print(f"Supabase connection failed ({type(exc).__name__}): {exc}")
