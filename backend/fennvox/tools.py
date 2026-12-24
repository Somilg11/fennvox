import hashlib
import re
import uuid
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .store import Store


class Arguments(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Lookup(Arguments):
    asset_id: str | None = Field(None, min_length=2, max_length=60)
    name: str | None = Field(None, min_length=2, max_length=60)

    @model_validator(mode="after")
    def has_query(self) -> "Lookup":
        if not self.asset_id and not self.name:
            raise ValueError("Supply an asset_id or name")
        return self


class Existing(Arguments):
    asset_id: str = Field(min_length=2, max_length=60)


class Draft(Existing):
    issue: str = Field(min_length=8, max_length=600)
    reported_urgency: Literal["low", "normal", "high", "critical"]


class Create(Arguments):
    draft_id: str = Field(min_length=10, max_length=60)
    confirmation: Literal[True]


MODELS: dict[str, type[Arguments]] = {
    "lookup_equipment": Lookup,
    "list_existing_tickets": Existing,
    "draft_ticket": Draft,
    "create_ticket": Create,
}
DESCRIPTIONS = {
    "lookup_equipment": "Find synthetic equipment by ID or partial name. Never invent assets.",
    "list_existing_tickets": "List already created maintenance tickets for a verified asset ID.",
    "draft_ticket": "Draft only after the user provides asset, specific issue and urgency.",
    "create_ticket": "Create a presented draft after explicit user confirmation. Server guarded.",
}
TOOL_SCHEMAS = [
    {
        "type": "function",
        "function": {
            "name": name,
            "description": DESCRIPTIONS[name],
            "parameters": model.model_json_schema(),
        },
    }
    for name, model in MODELS.items()
]
# Clarification is a finite speech act. LLM prose never supplies business facts or action claims.
TOOL_SCHEMAS.append(
    {
        "type": "function",
        "function": {
            "name": "ask",
            "description": "Ask for missing information or clarify an unsupported request.",
            "parameters": {
                "type": "object",
                "properties": {
                    "field": {
                        "type": "string",
                        "enum": ["asset", "issue", "urgency", "confirmation", "clarify"],
                    }
                },
                "required": ["field"],
                "additionalProperties": False,
            },
        },
    }
)
QUESTIONS = {
    "asset": "Which equipment needs attention? Please give its asset ID or name.",
    "issue": "What is happening with the equipment? Describe the fault you noticed.",
    "urgency": "How urgent is this issue: low, normal, high, or critical?",
    "confirmation": "Please review the proposed ticket. Say confirm ticket or use Confirm ticket.",
    "clarify": "I can look up equipment and draft a maintenance ticket. What needs attention?",
}


class Tools:
    def __init__(self, store: Store, session: str) -> None:
        self.store, self.session = store, session
        self.verified: set[str] = set()
        self.active_draft: str | None = None
        self.confirmed: str | None = None

    async def run(self, name: str, arguments: dict) -> dict:
        if name not in MODELS:
            raise ValueError("Unknown tool")
        if not await self.store.tool_allowed(name):
            raise ValueError(f"{name} is disabled by local policy")
        args = MODELS[name].model_validate(arguments).model_dump()
        if name == "lookup_equipment":
            if args["asset_id"]:
                rows = await self.store.query(
                    "SELECT * FROM assets WHERE asset_id=?", (args["asset_id"].upper(),)
                )
            else:
                rows = await self.store.query(
                    "SELECT * FROM assets WHERE instr(lower(name),lower(?))>0", (args["name"],)
                )
            if len(rows) == 1:
                self.verified.add(rows[0]["asset_id"])
            return {"equipment": rows}
        if name in ("list_existing_tickets", "draft_ticket"):
            args["asset_id"] = args["asset_id"].upper()
            if args["asset_id"] not in self.verified:
                raise ValueError("Look up and verify equipment first")
        if name == "list_existing_tickets":
            return {
                "tickets": await self.store.query(
                    "SELECT * FROM tickets WHERE asset_id=? ORDER BY created DESC LIMIT 20",
                    (args["asset_id"],),
                )
            }
        if name == "draft_ticket":
            # One open ticket per asset prevents paraphrased duplicates as well as exact repeats.
            existing = await self.store.query(
                "SELECT * FROM tickets WHERE asset_id=?", (args["asset_id"],)
            )
            if existing:
                return {"existing_ticket": existing[0]}
            issue = re.sub(r"\s+", " ", args["issue"].casefold()).strip(" .!?")
            fingerprint = hashlib.sha256(f"{args['asset_id']}:{issue}".encode()).hexdigest()
            draft_id = str(uuid.uuid4())
            await self.store.execute(
                "INSERT INTO drafts VALUES (?,?,?,?,?,?,0)",
                (
                    draft_id,
                    self.session,
                    args["asset_id"],
                    args["issue"],
                    args["reported_urgency"],
                    fingerprint,
                ),
            )
            self.active_draft, self.confirmed = draft_id, None
            return {"draft": {"id": draft_id, **args}}
        if args["draft_id"] != self.active_draft or self.confirmed != self.active_draft:
            raise ValueError("No explicit user confirmation for the active draft")
        return {"ticket": await self.store.create(self.session, args["draft_id"], True)}

    async def presented(self, draft_id: str) -> None:
        await self.store.execute(
            "UPDATE drafts SET presented=1 WHERE id=? AND session_id=?", (draft_id, self.session)
        )


def speech_for(name: str, result: dict) -> str:
    if "error" in result:
        return "That operation did not succeed. Please check the details and try again."
    if name == "lookup_equipment":
        assets = result["equipment"]
        if not assets:
            return "I could not find that equipment. Please check the asset ID or name."
        return " ".join(
            f"{a['name']}, asset {a['asset_id']}, is at {a['location']}. "
            f"Its recorded status is {a['status']}."
            for a in assets
        )
    if name == "list_existing_tickets":
        tickets = result["tickets"]
        return (
            f"There are {len(tickets)} existing tickets for this asset."
            if tickets
            else "There are no existing tickets for this asset."
        )
    if "existing_ticket" in result:
        return (
            f"Ticket {result['existing_ticket']['id']} already exists for this asset. "
            "No new draft was made."
        )
    if "draft" in result:
        d = result["draft"]
        return (
            f"I drafted a {d['reported_urgency']} urgency ticket for {d['asset_id']}. "
            f"Issue: {d['issue']}. Say confirm ticket to create it, or review it on screen."
        )
    t = result["ticket"]
    return (
        f"Ticket {t['id']} already exists. No duplicate was created."
        if t["duplicate"]
        else f"Ticket {t['id']} was created successfully for {t['asset_id']}."
    )
