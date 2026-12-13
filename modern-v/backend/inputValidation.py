"""Shared strict base model for API request bodies."""

from pydantic import BaseModel, ConfigDict


class StrictInputModel(BaseModel):
    # Reject unexpected fields so callers cannot rely on silently ignored input.
    model_config = ConfigDict(extra="forbid")
