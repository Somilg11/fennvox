"""Local tool permissions. Creation confirmation is an immutable server requirement."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool

ToolName = Literal["lookup_equipment", "list_existing_tickets", "draft_ticket", "create_ticket"]
TOOL_POLICY = {
    "lookup_equipment": {
        "label": "Look up equipment",
        "category": "Read",
        "description": "Read synthetic equipment IDs, names, locations and recorded status.",
        "confirmation": False,
    },
    "list_existing_tickets": {
        "label": "Read existing tickets",
        "category": "Read",
        "description": "List tickets for equipment verified in this session.",
        "confirmation": False,
    },
    "draft_ticket": {
        "label": "Prepare a ticket draft",
        "category": "Prepare",
        "description": "Save a reviewable proposal. This does not create a maintenance ticket.",
        "confirmation": False,
    },
    "create_ticket": {
        "label": "Create a maintenance ticket",
        "category": "Write",
        "description": "Create the active, presented draft only after explicit user confirmation.",
        "confirmation": True,
    },
}


class PolicyUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    rules: dict[ToolName, StrictBool] = Field(min_length=1, max_length=4)
