"""Admin-only CRUD routes for enquiry records."""

import logging
import re
from datetime import datetime, timezone
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, EmailStr, Field, field_validator

from dashboardLogin import require_dashboard_admin
from supabaseClient import get_supabase

router = APIRouter(
    prefix="/enquiries",
    tags=["dashboard enquiries"],
    dependencies=[Depends(require_dashboard_admin)],
)
logger = logging.getLogger(__name__)

EnquiryType = Literal["contact", "quote"]
EnquiryStatus = Literal["new", "contacted", "quoted", "closed"]
PreferredContact = Literal["WhatsApp", "phone", "email"]
Visualise3D = Literal["yes", "more_information", "no"]


class EnquiryCreate(BaseModel):
    type: EnquiryType
    status: EnquiryStatus = "new"
    customer_name: str = Field(min_length=1, max_length=150)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=30)
    preferred_contact: PreferredContact | None = None
    project_type: str | None = Field(default=None, max_length=100)
    message: str | None = None
    street_address: str | None = None
    city: str | None = Field(default=None, max_length=100)
    budget: str | None = Field(default=None, max_length=100)
    visualise_3d: Visualise3D | None = None
    other_project_details: str | None = None
    internal_notes: str | None = None

    @field_validator("customer_name")
    @classmethod
    def clean_customer_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Customer name cannot be blank")
        return value


class EnquiryUpdate(BaseModel):
    type: EnquiryType | None = None
    status: EnquiryStatus | None = None
    customer_name: str | None = Field(default=None, min_length=1, max_length=150)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=30)
    preferred_contact: PreferredContact | None = None
    project_type: str | None = Field(default=None, max_length=100)
    message: str | None = None
    street_address: str | None = None
    city: str | None = Field(default=None, max_length=100)
    budget: str | None = Field(default=None, max_length=100)
    visualise_3d: Visualise3D | None = None
    other_project_details: str | None = None
    internal_notes: str | None = None

    @field_validator("customer_name")
    @classmethod
    def clean_customer_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Customer name cannot be blank")
        return value


def db_call(operation, message: str):
    try:
        return operation()
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Dashboard enquiry database operation failed")
        raise HTTPException(status_code=502, detail=message) from exc


def count_rows(*, status: str | None = None, enquiry_type: str | None = None, visualise: str | None = None) -> int:
    query = get_supabase().table("enquiries").select("id", count="exact", head=True)
    if status:
        query = query.eq("status", status)
    if enquiry_type:
        query = query.eq("type", enquiry_type)
    if visualise:
        query = query.eq("visualise_3d", visualise)
    return query.execute().count or 0


@router.get("")
def list_enquiries(
    q: Annotated[str | None, Query(max_length=100)] = None,
    status: EnquiryStatus | None = None,
    enquiry_type: Annotated[EnquiryType | None, Query(alias="type")] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
):
    def fetch():
        query = get_supabase().table("enquiries").select("*", count="exact")
        if status:
            query = query.eq("status", status)
        if enquiry_type:
            query = query.eq("type", enquiry_type)

        # Remove PostgREST filter punctuation from user supplied search text.
        search_term = re.sub(r"[^a-zA-Z0-9@._+\-\s]", " ", q or "")
        search_term = " ".join(search_term.split())
        if search_term:
            query = query.or_(
                f"customer_name.ilike.%{search_term}%,email.ilike.%{search_term}%,"
                f"phone.ilike.%{search_term}%,project_type.ilike.%{search_term}%"
            )

        result = (
            query.order("created_at", desc=True)
            .range((page - 1) * page_size, page * page_size - 1)
            .execute()
        )
        return {
            "items": result.data or [],
            "total": result.count or 0,
            "page": page,
            "page_size": page_size,
            "stats": {
                "total": count_rows(),
                "new": count_rows(status="new"),
                "quotes": count_rows(enquiry_type="quote"),
                "interested_in_3d": count_rows(visualise="yes") + count_rows(visualise="more_information"),
            },
        }

    return db_call(fetch, "Could not load enquiries")


@router.get("/{enquiry_id}")
def get_enquiry(enquiry_id: UUID):
    def fetch():
        result = get_supabase().table("enquiries").select("*").eq("id", str(enquiry_id)).limit(1).execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Enquiry not found")
        return result.data[0]

    return db_call(fetch, "Could not load this enquiry")


@router.post("", status_code=201)
def create_enquiry(enquiry: EnquiryCreate):
    def insert():
        result = (
            get_supabase()
            .table("enquiries")
            .insert(enquiry.model_dump(mode="json"))
            .select("*")
            .single()
            .execute()
        )
        return result.data

    return db_call(insert, "Could not create enquiry")


@router.patch("/{enquiry_id}")
def update_enquiry(enquiry_id: UUID, changes: EnquiryUpdate):
    updates = changes.model_dump(exclude_unset=True, mode="json")
    if not updates:
        raise HTTPException(status_code=400, detail="Provide at least one field to update")
    for required_field in ("type", "status", "customer_name", "email"):
        if required_field in updates and updates[required_field] is None:
            raise HTTPException(status_code=422, detail=f"{required_field} cannot be null")
    updates["updated_at"] = datetime.now(timezone.utc).isoformat()

    def update():
        result = (
            get_supabase()
            .table("enquiries")
            .update(updates)
            .eq("id", str(enquiry_id))
            .select("*")
            .execute()
        )
        if not result.data:
            raise HTTPException(status_code=404, detail="Enquiry not found")
        return result.data[0]

    return db_call(update, "Could not update enquiry")


@router.delete("/{enquiry_id}")
def delete_enquiry(enquiry_id: UUID):
    def delete():
        result = (
            get_supabase()
            .table("enquiries")
            .delete()
            .eq("id", str(enquiry_id))
            .select("id")
            .execute()
        )
        if not result.data:
            raise HTTPException(status_code=404, detail="Enquiry not found")
        return {"deleted": True, "id": str(enquiry_id)}

    return db_call(delete, "Could not delete enquiry")
