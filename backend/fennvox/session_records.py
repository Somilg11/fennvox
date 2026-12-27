"""Deterministic views of persisted incident evidence. No provider summaries or writes."""

import re
from datetime import datetime
from typing import Any


def seconds_between(start: str | None, end: str | None) -> float | None:
    if not start or not end:
        return None
    try:
        return max(
            0.0, (datetime.fromisoformat(end) - datetime.fromisoformat(start)).total_seconds()
        )
    except (TypeError, ValueError):
        return None


def summarize_session(
    session: dict, events: list[dict], drafts: list[dict], tickets: list[dict], assets: list[dict]
) -> dict[str, Any]:
    transcript = [event for event in events if event["kind"] == "transcript"]
    user_messages = [event for event in transcript if event["data"].get("role") == "user"]
    tools = [event for event in events if event["kind"] == "tool"]
    turns = [event for event in events if event["kind"] == "turn"]
    blocked = [event for event in tools if is_policy_blocked(event["data"])]
    failures = [event for event in events if event["kind"] == "failure"]
    failed_tools = [event for event in tools if event["data"].get("ok") is False]
    own_tickets = [
        ticket for ticket in tickets if ticket.get("draft_id") in {d["id"] for d in drafts}
    ]
    revoked = {
        event["data"].get("draft_id") for event in events if event["kind"] == "draft_revoked"
    }
    eligible_drafts = [draft for draft in drafts if draft["id"] not in revoked]
    latest_draft = eligible_drafts[-1] if eligible_drafts else None
    pending = (
        latest_draft
        if latest_draft
        and not any(ticket.get("draft_id") == latest_draft["id"] for ticket in tickets)
        else None
    )
    linked_ticket = own_tickets[-1] if own_tickets else None
    referenced_ticket = None
    verified_assets: list[str] = []
    reported_asset = issue = urgency = None
    # Older sessions have no structured urgency; recover explicit words only,
    # never infer severity from the reported defect or the model's reply.
    for event in user_messages:
        speech = str(event["data"].get("text", "")).casefold()
        explicit = re.search(
            r"(?:urgency|priority|severity|प्राथमिकता)\s*(?:is|hai|है|:|=)?\s*(low|normal|high|critical)\b",
            speech,
        )
        if explicit and not re.search(r"^\s*(?:not|nahi|नहीं)", speech[explicit.end() :]):
            urgency = explicit.group(1)
        elif explicit:
            urgency = None
    for event in tools:
        data = event["data"]
        result = data.get("result") or {}
        args = data.get("arguments") or {}
        if not isinstance(result, dict) or not isinstance(args, dict):
            continue
        if args.get("issue"):
            issue = str(args["issue"])
        if args.get("reported_urgency") and data.get("ok") is True:
            urgency = str(args["reported_urgency"])
        if args.get("asset_id"):
            reported_asset = str(args["asset_id"])
        found = result.get("equipment")
        if data.get("name") == "lookup_equipment" and isinstance(found, list) and len(found) == 1:
            asset_id = found[0].get("asset_id")
            if asset_id and asset_id not in verified_assets:
                verified_assets.append(asset_id)
        candidate = result.get("ticket") or result.get("existing_ticket")
        if isinstance(candidate, dict):
            referenced_ticket = next((t for t in tickets if t["id"] == candidate.get("id")), None)
    incident = linked_ticket or pending
    if incident:
        issue = incident.get("issue") or issue
        urgency = incident.get("urgency") or urgency
        reported_asset = incident.get("asset_id") or reported_asset
    asset_id = reported_asset or (verified_assets[-1] if verified_assets else None)
    asset = next((item for item in assets if item["asset_id"] == asset_id), None)
    metadata: dict[str, Any] = next(
        (event["data"] for event in events if event["kind"] == "session_metadata"), {}
    )
    # Older calls may have used a custom agent. The feature is gone; its history stays.
    agent_id = metadata.get("agent_asset_id", "warehouse")
    agent_name = metadata.get("agent_asset_name", "Warehouse maintenance")
    agent_mode = metadata.get("agent_asset_mode", "maintenance")
    if agent_mode == "conversation" and user_messages and not failures and not failed_tools:
        outcome = "conversation"
    elif linked_ticket:
        outcome = "ticket_created"
    elif blocked:
        outcome = "blocked"
    elif pending:
        outcome = "draft_pending"
    elif referenced_ticket:
        outcome = "existing_ticket"
    elif failures or failed_tools:
        outcome = "failed"
    elif verified_assets:
        outcome = "lookup_only"
    elif user_messages:
        outcome = "reported"
    elif not events or all(
        event["kind"] in ("session", "session_metadata", "state_interval") for event in events
    ):
        outcome = "no_activity"
    else:
        outcome = "unknown"
    first_report = str(user_messages[0]["data"].get("text", "")) if user_messages else None
    language = next(
        (
            event["data"]["language"]
            for event in reversed(events)
            if event["data"].get("language") in ("en-IN", "hi-IN", "hinglish")
        ),
        None,
    )
    timing: dict[str, float | None] = {}
    for key in ("stt_ms", "llm_ms", "tts_ms", "first_audio_ms"):
        samples = [
            float(event["data"][key])
            for event in turns
            if isinstance(event["data"].get(key), (int, float))
        ]
        timing[key] = round(sum(samples) / len(samples), 1) if samples else None
    last = events[-1]["at"] if events else session.get("started")
    return {
        **session,
        "agent_asset_id": agent_id,
        "agent_asset_name": agent_name,
        "agent_asset_mode": agent_mode,
        "title": (issue or first_report or "No incident report")[:120],
        "first_report": first_report,
        "issue": issue,
        "asset_id": asset_id,
        "asset_name": asset.get("name") if asset else None,
        "asset_verified": asset_id in verified_assets or bool(incident),
        "reported_urgency": urgency,
        "language": language,
        "outcome": outcome,
        "duration_seconds": seconds_between(session.get("started"), session.get("ended")),
        "last_activity": last,
        "counts": {
            "messages": len(transcript),
            "user_turns": len(user_messages),
            "tool_calls": len(tools),
            "blocked_actions": len(blocked),
            "failures": len(failures) + len(failed_tools),
            "completed_turns": len(turns),
        },
        "timing": timing,
        "ticket": linked_ticket or referenced_ticket,
        "draft": pending,
        "blocked_actions": [
            {
                "name": event["data"].get("name"),
                "reason": (event["data"].get("result") or {}).get("error"),
                "at": event["at"],
            }
            for event in blocked
        ],
    }


def is_policy_blocked(data: dict) -> bool:
    result = data.get("result") or {}
    if not isinstance(result, dict):
        return False
    return result.get("error_code") == "policy_blocked" or (
        isinstance(result.get("error"), str)
        and "disabled by local policy" in result["error"].lower()
    )
