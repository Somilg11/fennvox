import hashlib
import re
import unicodedata
import uuid
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .company import Company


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
    "lookup_equipment": "Find a machine by ID or partial name. Never invent assets.",
    "list_existing_tickets": "List open maintenance tickets for a verified asset ID.",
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
# Neither writes anything. Asking is a finite speech act; answering uses only the saved notes.
TOOL_SCHEMAS.append(
    {
        "type": "function",
        "function": {
            "name": "answer_from_notes",
            "description": (
                "Answer a question about the machine that was looked up, such as what it "
                "is or how to set or use it. Never use it to report or raise a ticket."
            ),
            "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
        },
    }
)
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
    "confirmation": "Please check the ticket. If it is right, say yes.",
    "clarify": "I can look up equipment and draft a maintenance ticket. What needs attention?",
}


def asset_key(value: str) -> str:
    """Ignore separators only. Never use edit distance or infer an unknown identifier."""
    normalized = re.sub(r"[\s\-_/.]+", "", unicodedata.normalize("NFKC", value)).casefold()
    for spoken, latin in (("सीवी", "cv"), ("एसी", "ac"), ("डीके", "dk"), ("एफएल", "fl")):
        if normalized.startswith(spoken):
            normalized = latin + normalized[len(spoken) :]
            break
    return "".join(str(unicodedata.decimal(ch)) if ch.isdecimal() else ch for ch in normalized)


def explicit_asset_ids(text: str, assets: list[dict]) -> list[str]:
    """Resolve complete identifiers in technician text, without fuzzy matching."""
    normalized = unicodedata.normalize("NFKC", text).casefold()
    normalized = "".join(
        str(unicodedata.decimal(ch)) if ch.isdecimal() else ch for ch in normalized
    )
    aliases = {"cv": r"सी[\s-]*वी", "ac": r"ए[\s-]*सी", "dk": r"डी[\s-]*के", "fl": r"एफ[\s-]*एल"}
    found: list[tuple[int, int, str]] = []
    for row in assets:
        # Lists mix styles: CV-04, M/C-12-A, PRESS 5, 1042. People say the parts, not marks.
        parts = re.findall(r"[a-z]+|[0-9]+", row["asset_id"].casefold())
        if not parts:
            continue
        spoken = [
            f"(?:{part}|{aliases[part]})" if index == 0 and part in aliases else part
            for index, part in enumerate(parts)
        ]
        pattern = r"(?<![a-z0-9])" + r"[\s\-_/.]*".join(spoken) + r"(?![a-z0-9])"
        found += [(*match.span(), row["asset_id"]) for match in re.finditer(pattern, normalized)]
    # "CV-04-A" also contains "CV-04": keep only the longest identifier at each place.
    return list(
        dict.fromkeys(
            asset
            for start, end, asset in found
            if not any(a <= start and end <= b and b - a > end - start for a, b, _ in found)
        )
    )


SPOKEN = {
    word: str(number)
    for number, word in enumerate(
        "zero one two three four five six seven eight nine ten eleven twelve".split()
    )
}


def name_key(value: str) -> str:
    """Compare spoken names word by word. "Machine 2" and "machine 02" sound the same."""
    text = unicodedata.normalize("NFKC", value).casefold()
    text = "".join(str(unicodedata.decimal(ch)) if ch.isdecimal() else ch for ch in text)
    words = re.findall(r"[^\s\-_/.,;:!?।'’\"“”()]+", text)
    words = [str(int(word)) if word.isdecimal() else SPOKEN.get(word, word) for word in words]
    # "Zero three" is how people read 03 aloud.
    return " ".join(
        word
        for word, after in zip(words, [*words[1:], ""], strict=True)
        if not (word == "0" and after.isdecimal())
    )


def saved_names(row: dict) -> list[str]:
    names = (row["name"], *row["details"].get("other_names", []))
    return [key for key in map(name_key, names) if key]


def spoken_terms(assets: list[dict]) -> list[str]:
    """What callers call these machines, for speech recognition. Names come before other names."""
    names = [row["name"] for row in assets]
    names += [name for row in assets for name in row["details"].get("other_names", [])]
    names += [row["asset_id"] for row in assets]
    return list(dict.fromkeys(name for name in names if 2 <= len(name) <= 64))


def named_assets(text: str, assets: list[dict]) -> list[str]:
    """Machines whose complete saved name the caller said, without fuzzy matching."""
    spoken = f" {name_key(text)} "
    found = [
        (key, row["asset_id"]) for row in assets for key in saved_names(row) if f" {key} " in spoken
    ]
    # "Filling machine 02" also contains "filling machine": the longer name wins.
    return list(
        dict.fromkeys(
            asset
            for key, asset in found
            if not any(key != other and f" {key} " in f" {other} " for other, _ in found)
        )
    )


class PolicyBlocked(ValueError):
    def __init__(self, name: str) -> None:
        self.tool = name
        super().__init__(f"{name} is disabled by local policy")


class Tools:
    def __init__(self, store: Company, session: str) -> None:
        self.store, self.session = store, session
        self.verified: set[str] = set()
        self.current_asset: str | None = None
        self.active_draft: str | None = None
        self.confirmed: str | None = None

    async def run(self, name: str, arguments: dict) -> dict:
        if name not in MODELS:
            raise ValueError("Unknown tool")
        if not await self.store.tool_allowed(name):
            raise PolicyBlocked(name)
        args = MODELS[name].model_validate(arguments).model_dump()
        if name == "lookup_equipment":
            self.current_asset = None
            self.active_draft = self.confirmed = None
            assets = await self.store.machines()
            query_value = args["asset_id"] or args["name"]
            explicit = explicit_asset_ids(query_value, assets)
            if explicit:
                rows = [row for row in assets if row["asset_id"] in explicit]
            else:
                rows = [
                    row
                    for row in assets
                    if args["asset_id"]
                    and asset_key(row["asset_id"]) == asset_key(args["asset_id"])
                ]
            # Models also put a spoken name into the ID field, so an unknown ID is tried as a name.
            query = name_key(args["name"] or args["asset_id"])
            if not rows and query:
                names = {row["asset_id"]: saved_names(row) for row in assets}
                rows = (
                    [row for row in assets if query in names[row["asset_id"]]]
                    # Part of a name is enough only when it was given as a name.
                    or [
                        row
                        for row in assets
                        if args["name"] and any(query in n for n in names[row["asset_id"]])
                    ]
                    # "The big belt near the dock" still contains the saved name "big belt".
                    or [
                        row
                        for row in assets
                        if any(f" {n} " in f" {query} " for n in names[row["asset_id"]])
                    ]
                )
            outcome = "found" if len(rows) == 1 else "ambiguous" if rows else "not_found"
            if len(rows) == 1:
                self.current_asset = rows[0]["asset_id"]
                self.verified.add(self.current_asset)
            # The saved notes stay out of history; only answer_from_notes reads them.
            found = [{key: row[key] for key in ("asset_id", "name", "location")} for row in rows]
            return {
                "equipment": found,
                "outcome": outcome,
                "canonical_asset_id": self.current_asset,
            }
        if name in ("list_existing_tickets", "draft_ticket"):
            canonical = next(
                (item for item in self.verified if asset_key(item) == asset_key(args["asset_id"])),
                None,
            )
            if canonical is None or canonical != self.current_asset:
                raise ValueError("Look up and verify the current equipment first")
            args["asset_id"] = canonical
        if name == "list_existing_tickets":
            existing = await self.store.open_ticket(args["asset_id"])
            return {"tickets": [existing] if existing else []}
        if name == "draft_ticket":
            # One open ticket per asset prevents paraphrased duplicates as well as exact repeats.
            existing = await self.store.open_ticket(args["asset_id"])
            if existing:
                return {"existing_ticket": existing}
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
    if result.get("error_code") == "policy_blocked":
        return (
            "This action is disabled in workspace Permissions. No action was taken. "
            "A supervisor can review the rule there; I will not change it."
        )
    if result.get("outcome") == "ambiguous":
        return (
            "More than one equipment record matches. Please give the exact asset ID; "
            "I have not selected one."
        )
    if "error" in result:
        return "That operation did not succeed. Please check the details and try again."
    if name == "lookup_equipment":
        assets = result["equipment"]
        if not assets:
            return "I could not find that equipment. Please check the asset ID or name."
        return " ".join(
            f"{a['name']}, asset {a['asset_id']}, is at {a['location']}." for a in assets
        )
    if name == "list_existing_tickets":
        tickets = result["tickets"]
        return (
            f"Ticket {tickets[0]['id']} is already open for this machine, so I will not add one."
            if tickets
            else "There are no open tickets for this machine."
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
            f"Issue: {d['issue'].rstrip(' .।')}. Is that right? Say yes to send it."
        )
    t = result["ticket"]
    return (
        f"Ticket {t['id']} already exists. No duplicate was created."
        if t["duplicate"]
        else f"Ticket {t['id']} was created successfully for {t['asset_id']}."
    )
