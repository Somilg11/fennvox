"""Developer workspace data for one company: agents, operations, analytics and usage."""

import json
import uuid
from collections import Counter
from datetime import UTC, datetime, timedelta

from .company import Company
from .store import now


class Insights(Company):
    async def agent_assets(self) -> list[dict]:
        from .agent_assets import BUILTIN

        rows = await self.query(
            "SELECT * FROM agent_assets WHERE company_id=? ORDER BY updated_at DESC LIMIT 100",
            (self.id,),
        )
        return [
            dict(BUILTIN),
            *[
                {
                    **json.loads(row["profile"]),
                    "id": row["id"],
                    "builtin": False,
                    "mode": "conversation",
                    "updated_at": row["updated_at"],
                }
                for row in rows
            ],
        ]

    async def agent_asset(self, asset_id: str) -> dict | None:
        from .agent_assets import BUILTIN

        if asset_id == "warehouse":
            return dict(BUILTIN)
        rows = await self.query(
            "SELECT * FROM agent_assets WHERE id=? AND company_id=?", (asset_id, self.id)
        )
        if not rows:
            return None
        row = rows[0]
        return {
            **json.loads(row["profile"]),
            "id": row["id"],
            "builtin": False,
            "mode": "conversation",
            "updated_at": row["updated_at"],
        }

    async def save_agent_asset(self, profile: dict, asset_id: str | None = None) -> dict:
        from .agent_assets import AgentProfile

        validated = AgentProfile.model_validate(profile).model_dump()
        date = now()
        async with self.connect() as db:
            await db.execute("BEGIN IMMEDIATE")
            if asset_id:
                cursor = await db.execute(
                    "UPDATE agent_assets SET profile=?,updated_at=? WHERE id=? AND company_id=?",
                    (json.dumps(validated, ensure_ascii=False), date, asset_id, self.id),
                )
                if not cursor.rowcount:
                    raise ValueError("Agent asset does not exist or is built in")
            else:
                count = await (
                    await db.execute(
                        "SELECT count(*) FROM agent_assets WHERE company_id=?", (self.id,)
                    )
                ).fetchone()
                if count and count[0] >= 100:
                    raise ValueError("Agent asset limit reached")
                asset_id = str(uuid.uuid4())
                await db.execute(
                    "INSERT INTO agent_assets(id,profile,created_at,updated_at,company_id) "
                    "VALUES (?,?,?,?,?)",
                    (asset_id, json.dumps(validated, ensure_ascii=False), date, date, self.id),
                )
            await db.commit()
        return {
            **validated,
            "id": asset_id,
            "builtin": False,
            "mode": "conversation",
            "updated_at": date,
        }

    async def delete_agent_asset(self, asset_id: str) -> bool:
        """Remove a custom context; historical session snapshots stay intact."""
        if asset_id == "warehouse":
            return False
        async with self.connect() as db:
            cursor = await db.execute(
                "DELETE FROM agent_assets WHERE id=? AND company_id=?", (asset_id, self.id)
            )
            await db.commit()
            return cursor.rowcount > 0

    async def operations_report(self) -> dict:
        records = await self.session_records(100)
        tickets = await self.query(
            "SELECT * FROM tickets WHERE company_id=? ORDER BY created DESC LIMIT 100", (self.id,)
        )
        totals = (
            await self.query("SELECT count(*) AS n FROM sessions WHERE company_id=?", (self.id,))
        )[0]
        ticket_count = (
            await self.query("SELECT count(*) AS n FROM tickets WHERE company_id=?", (self.id,))
        )[0]
        cases = [
            {
                "id": row["id"],
                "session_id": row["id"],
                "asset_id": row["asset_id"],
                "asset_name": row["asset_name"],
                "asset_verified": row["asset_verified"],
                "issue": row["issue"] or row["first_report"],
                "reported_urgency": row["reported_urgency"],
                "status": row["outcome"],
                "at": row["last_activity"],
                "ticket_id": row["ticket"]["id"] if row["ticket"] else None,
                "ticket": row["ticket"],
                "blocked_actions": row["blocked_actions"],
            }
            for row in records
            if row["outcome"] != "no_activity" and row["agent_asset_mode"] == "maintenance"
        ]
        linked = {
            case["ticket_id"]
            for case in cases
            if case["ticket_id"] and case["status"] == "ticket_created"
        }
        cases.extend(
            {
                "id": ticket["id"],
                "session_id": None,
                "asset_id": ticket["asset_id"],
                "asset_name": None,
                "asset_verified": True,
                "issue": ticket["issue"],
                "reported_urgency": ticket["urgency"],
                "status": "ticket_created",
                "at": ticket["created"],
                "ticket_id": ticket["id"],
                "ticket": ticket,
                "blocked_actions": [],
            }
            for ticket in tickets
            if ticket["id"] not in linked
        )
        cases.sort(key=lambda item: item["at"] or "", reverse=True)
        latency = []
        for record in records:
            if any(value is not None for value in record["timing"].values()):
                latency.append(
                    {"at": record["last_activity"], "session_id": record["id"], **record["timing"]}
                )
        return {
            "summary": {
                "sessions": totals["n"],
                "confirmed_tickets": ticket_count["n"],
                "pending_drafts": sum(row["draft"] is not None for row in records),
                "blocked_sessions": sum(row["outcome"] == "blocked" for row in records),
                "unresolved_sessions": sum(
                    row["agent_asset_mode"] == "maintenance"
                    and row["outcome"] in ("blocked", "draft_pending", "failed", "reported")
                    for row in records
                ),
            },
            "cases": cases,
            "latency": list(reversed(latency)),
            "handover": {
                "generated_at": now(),
                "tickets": [case for case in cases if case["status"] == "ticket_created"],
                "pending": [
                    case
                    for case in cases
                    if case["status"] in ("draft_pending", "reported", "failed")
                ],
                "blocked": [case for case in cases if case["status"] == "blocked"],
            },
            "scope": "Incident cases and unresolved counts cover maintenance sessions "
            "among the most recent 100 sessions; "
            "up to 100 confirmed tickets are included. Session and ticket totals are lifetime. "
            "Timing values are recorded per-session averages, not acoustic measurements.",
        }

    async def analytics(self) -> dict:
        events = await self.query(
            "SELECT kind,data,at FROM events WHERE session_id IN "
            "(SELECT id FROM sessions WHERE company_id=?) ORDER BY id DESC LIMIT 10000",
            (self.id,),
        )
        parsed = [(e["kind"], json.loads(e["data"])) for e in events]
        turns = [data for kind, data in parsed if kind == "turn"]
        tools = [data for kind, data in parsed if kind == "tool"]
        count = await self.query(
            "SELECT count(*) AS n FROM sessions WHERE company_id=?", (self.id,)
        )
        tickets = await self.query(
            "SELECT count(*) AS n FROM tickets WHERE company_id=?", (self.id,)
        )
        today = datetime.now(UTC).date()
        days = [(today - timedelta(days=index)).isoformat() for index in reversed(range(14))]
        activity = Counter(
            (event["at"][:10], json.loads(event["data"])["name"])
            for event in events
            if event["kind"] == "tool" and event["at"][:10] in days
        )
        daily_sessions = await self.query(
            "SELECT substr(started,1,10) AS day,count(*) AS count FROM sessions "
            "WHERE company_id=? AND substr(started,1,10)>=? GROUP BY day ORDER BY day",
            (self.id, days[0]),
        )
        return {
            "conversations": count[0]["n"],
            "tickets": tickets[0]["n"],
            "interruptions": sum(kind == "interruption" for kind, _ in parsed),
            "tokens": {
                key: sum(t.get("tokens", {}).get(key, 0) for t in turns)
                for key in ("input", "output")
            },
            "turns": turns,
            "activity_days": days,
            "tool_activity": [
                {"day": day, "name": name, "count": amount}
                for (day, name), amount in sorted(activity.items())
            ],
            "daily_sessions": daily_sessions,
            "tool_outcomes": {
                "success": sum(bool(t["ok"]) for t in tools),
                "failure": sum(not t["ok"] for t in tools),
            },
            "playback_stops": [d for k, d in parsed if k == "playback_stop"],
            "state_time": {
                state: sum(
                    data.get("ms", 0)
                    for kind, data in parsed
                    if kind == "state_interval" and data.get("state") == state
                )
                for state in (
                    "listening",
                    "transcribing",
                    "thinking",
                    "speaking",
                    "interrupted",
                    "error",
                )
            },
            "permissions": await self.permissions(),
            "window": "Most recent 10,000 events; lifetime conversation and ticket counts",
        }

    async def usage_report(self, days: int) -> dict:
        start = (datetime.now(UTC).date() - timedelta(days=days - 1)).isoformat()
        # Usage rows name only their call, so the call decides whose they are.
        rows = (
            "usage_events WHERE at>=? "
            "AND session_id IN (SELECT id FROM sessions WHERE company_id=?)"
        )
        scope = (start, self.id)
        fields = (
            "count(*) AS turns,count(DISTINCT session_id) AS sessions,"
            "coalesce(sum(input_tokens),0) AS input_tokens,"
            "coalesce(sum(output_tokens),0) AS output_tokens,"
            "coalesce(sum(audio_input_seconds),0) AS audio_input_seconds,"
            "coalesce(sum(audio_output_seconds),0) AS audio_output_seconds,"
            "coalesce(sum(stt_ms),0) AS stt_ms,coalesce(sum(llm_ms),0) AS llm_ms,"
            "coalesce(sum(tts_ms),0) AS tts_ms,coalesce(sum(tool_ms),0) AS tool_ms,"
            "coalesce(sum(usage_complete=0),0) AS unreported_turns"
        )
        totals = (await self.query(f"SELECT {fields} FROM {rows}", scope))[0]
        providers = await self.query(
            f"SELECT provider,model,{fields} FROM {rows} "
            "GROUP BY provider,model ORDER BY input_tokens DESC",
            scope,
        )
        daily = await self.query(
            "SELECT substr(at,1,10) AS day,count(*) AS turns,"
            "coalesce(sum(input_tokens),0) AS input_tokens,"
            "coalesce(sum(output_tokens),0) AS output_tokens "
            f"FROM {rows} GROUP BY day ORDER BY day",
            scope,
        )
        recent = await self.query(f"SELECT * FROM {rows} ORDER BY at DESC LIMIT 80", scope)
        coverage = await self.query("SELECT value FROM metadata WHERE key='usage_started_at'")
        outcomes = await self.query(
            f"SELECT outcome,count(*) AS count FROM {rows} GROUP BY outcome",
            scope,
        )
        daily_models = await self.query(
            "SELECT provider,model,substr(at,1,10) AS day,"
            "coalesce(sum(input_tokens),0) AS input_tokens,"
            f"coalesce(sum(output_tokens),0) AS output_tokens FROM {rows} "
            "GROUP BY provider,model,day ORDER BY day",
            scope,
        )
        sources = await self.query(f"SELECT source,{fields} FROM {rows} GROUP BY source", scope)
        daily_sources = await self.query(
            "SELECT source,substr(at,1,10) AS day,coalesce(sum(input_tokens),0) AS input_tokens,"
            f"coalesce(sum(output_tokens),0) AS output_tokens FROM {rows} "
            "GROUP BY source,day ORDER BY day",
            scope,
        )
        return {
            "days": [
                (datetime.fromisoformat(start).date() + timedelta(days=index)).isoformat()
                for index in range(days)
            ],
            "period_days": days,
            "period_start": start,
            "totals": totals,
            "providers": providers,
            "sources": sources,
            "daily_by_model": daily_models,
            "daily_by_source": daily_sources,
            "daily": daily,
            "records": recent,
            "outcomes": outcomes,
            "coverage_started_at": coverage[0]["value"],
            "currency": None,
            "pricing_configured": False,
            "measurement_notes": [
                "Tokens are provider-reported. Missing or partial reports are flagged.",
                "Input audio is completed utterances sent to STT, including silence and pre-roll.",
                "Output audio measures synthesized speech, not audible playback.",
                "Inference time is awaited operation time, not CPU utilization.",
                "Historical events before the usage ledger began are not backfilled.",
            ],
        }
