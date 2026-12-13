"""Contact enquiry schema and API route."""

import logging
import re
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import EmailStr, Field, field_validator

from inputValidation import StrictInputModel
from supabaseClient import get_supabase

router = APIRouter(tags=["contact"])
logger = logging.getLogger(__name__)


class ContactRequest(StrictInputModel):
    name: str = Field(min_length=1, max_length=150)
    email: EmailStr = Field(max_length=254)
    phone: str | None = Field(default=None, max_length=30)
    preferred_contact: Literal["", "WhatsApp", "phone", "email"] = ""
    project_type: str | None = Field(default=None, max_length=100)
    message: str = Field(min_length=1, max_length=3000)

    @field_validator("name", "message")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be blank")
        return value

    @field_validator("phone", "project_type")
    @classmethod
    def blank_optional_text_to_none(cls, value: str | None) -> str | None:
        return value.strip() or None if value else None

    @field_validator("phone")
    @classmethod
    def validate_phone_characters(cls, value: str | None) -> str | None:
        if value and (
            not re.fullmatch(r"\+?[0-9\s().-]{7,30}", value)
            or not 7 <= sum(char.isdigit() for char in value) <= 18
        ):
            raise ValueError("Enter a valid phone number")
        return value


@router.post("/contact", status_code=201)
def submit_contact(contact: ContactRequest):
    enquiry = {
        "type": "contact",
        "customer_name": contact.name,
        "email": str(contact.email),
        "phone": contact.phone,
        "preferred_contact": contact.preferred_contact or None,
        "project_type": contact.project_type,
        "message": contact.message,
    }

    try:
        # Insert only; the public form does not need read access to enquiry rows.
        get_supabase().table("enquiries").insert(enquiry).execute()
        return {"message": "Contact enquiry received"}
    except Exception as exc:
        logger.exception("Supabase rejected contact enquiry insert")
        raise HTTPException(status_code=502, detail="Could not save the contact enquiry") from exc
