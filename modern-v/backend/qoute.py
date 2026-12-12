"""Quote request schema and API route."""

import logging
import re
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import EmailStr, Field, field_validator

from inputValidation import StrictInputModel
from supabaseClient import get_supabase

router = APIRouter(tags=["quotes"])
logger = logging.getLogger(__name__)


class QuoteRequest(StrictInputModel):
    first_name: str = Field(min_length=1, max_length=74)
    last_name: str = Field(min_length=1, max_length=75)
    email: EmailStr = Field(max_length=254)
    country_code: str = Field(pattern=r"^\+[1-9][0-9]{0,3}$")
    phone: str = Field(min_length=7, max_length=18)
    street_address: str = Field(min_length=1, max_length=250)
    city: str = Field(min_length=1, max_length=100)
    project_type: str = Field(min_length=1, max_length=100)
    visualise_3d: Literal["", "yes", "more_information", "no"] = ""
    other_project: str | None = Field(default=None, max_length=1000)
    budget: str = Field(min_length=1, max_length=100)

    @field_validator("first_name", "last_name", "street_address", "city", "project_type", "budget")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be blank")
        return value

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        if (
            not re.fullmatch(r"[0-9\s().-]+", value)
            or not 7 <= sum(character.isdigit() for character in value) <= 18
        ):
            raise ValueError("Phone number must contain 7 to 18 digits")
        return value.strip()

    @field_validator("other_project")
    @classmethod
    def strip_other_project(cls, value: str | None) -> str | None:
        return value.strip() or None if value else None


@router.post("/quote", status_code=201)
def submit_quote(quote: QuoteRequest):
    enquiry = {
        "type": "quote",
        "customer_name": f"{quote.first_name} {quote.last_name}",
        "email": str(quote.email),
        "phone": f"{quote.country_code} {quote.phone}",
        "project_type": quote.project_type,
        "street_address": quote.street_address,
        "city": quote.city,
        "budget": quote.budget,
        "visualise_3d": quote.visualise_3d or None,
        "other_project_details": quote.other_project,
    }

    try:
        # Do not request a returned row: an insert-only RLS policy may allow
        # submissions while intentionally denying SELECT access.
        get_supabase().table("enquiries").insert(enquiry).execute()
        return {"message": "Quote request received"}
    except Exception as exc:
        # Keep database details private from the caller, but log them for debugging.
        logger.exception("Supabase rejected quote enquiry insert")
        raise HTTPException(status_code=502, detail="Could not save the quote request") from exc
