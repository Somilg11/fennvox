"""SQLite operations. Synthetic equipment, session-scoped drafts and atomic creation."""

import contextlib
import json
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import aiosqlite

ASSETS = [
    ("CV-04", "Conveyor 04", "Packing line B", "Dorner 3200", "Operational"),
    ("FL-12", "Forklift 12", "Loading bay 2", "Toyota 8FBE", "Operational"),
    ("AC-07", "Air compressor 07", "Utility room", "Atlas Copco GA 15", "Operational"),
    ("DK-02", "Dock door 02", "North loading dock", "Rite-Hite RHV", "Under maintenance"),
]


def now() -> str:
    return datetime.now(UTC).isoformat()


class Store:
    def __init__(self, path: str) -> None:
        self.path = path

    @asynccontextmanager
    async def connect(self) -> AsyncIterator[aiosqlite.Connection]:
        connection = await aiosqlite.connect(self.path)
        connection.row_factory = aiosqlite.Row
        await connection.execute("PRAGMA busy_timeout=3000")
        try:
            yield connection
        finally:
            await connection.close()

    def restrict_access(self) -> None:
        """Transcripts are private: other accounts on this machine must not read them."""
        for suffix in ("", "-wal", "-shm"):
            with contextlib.suppress(OSError):
                Path(f"{self.path}{suffix}").chmod(0o600)

    async def initialize(self) -> None:
        Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        async with self.connect() as db:
            await db.executescript("""
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS agent_assets (
              id TEXT PRIMARY KEY, profile TEXT NOT NULL, created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS assets (
              asset_id TEXT PRIMARY KEY, name TEXT, location TEXT, model TEXT, status TEXT);
            CREATE TABLE IF NOT EXISTS sessions (
              id TEXT PRIMARY KEY, started TEXT, ended TEXT, provider TEXT, model TEXT);
            CREATE TABLE IF NOT EXISTS events (
              id INTEGER PRIMARY KEY, session_id TEXT, at TEXT, kind TEXT, data TEXT);
            CREATE INDEX IF NOT EXISTS events_session ON events(session_id, id);
            CREATE TABLE IF NOT EXISTS drafts (
              id TEXT PRIMARY KEY, session_id TEXT, asset_id TEXT, issue TEXT,
              urgency TEXT, fingerprint TEXT, presented INTEGER DEFAULT 0);
            CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT);
            CREATE TABLE IF NOT EXISTS tool_policy (
              name TEXT PRIMARY KEY, enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
              updated TEXT);
            CREATE TABLE IF NOT EXISTS policy_audit (
              id INTEGER PRIMARY KEY, at TEXT, changes TEXT);
            CREATE TABLE IF NOT EXISTS usage_events (
              id TEXT PRIMARY KEY, session_id TEXT NOT NULL, at TEXT NOT NULL,
              provider TEXT NOT NULL, model TEXT NOT NULL, source TEXT NOT NULL,
              outcome TEXT NOT NULL, input_tokens INTEGER CHECK(input_tokens>=0),
              output_tokens INTEGER CHECK(output_tokens>=0),
              audio_input_seconds REAL NOT NULL, audio_output_seconds REAL NOT NULL,
              stt_ms REAL NOT NULL, llm_ms REAL NOT NULL, tts_ms REAL NOT NULL,
              tool_ms REAL NOT NULL, usage_complete INTEGER NOT NULL DEFAULT 0);
            CREATE INDEX IF NOT EXISTS usage_events_time ON usage_events(at);
            CREATE INDEX IF NOT EXISTS usage_events_session ON usage_events(session_id);
            CREATE TABLE IF NOT EXISTS tickets (
              id TEXT PRIMARY KEY, draft_id TEXT UNIQUE, asset_id TEXT, issue TEXT,
              urgency TEXT, fingerprint TEXT UNIQUE, created TEXT);
            """)
            columns = await (await db.execute("PRAGMA table_info(usage_events)")).fetchall()
            if "usage_complete" not in {column["name"] for column in columns}:
                await db.execute(
                    "ALTER TABLE usage_events ADD COLUMN usage_complete INTEGER NOT NULL DEFAULT 0"
                )
            await db.executemany("INSERT OR IGNORE INTO assets VALUES (?,?,?,?,?)", ASSETS)
            from .policy import TOOL_POLICY

            await db.executemany(
                "INSERT OR IGNORE INTO tool_policy VALUES (?,1,?)",
                [(name, now()) for name in TOOL_POLICY],
            )
            await db.execute(
                "INSERT OR IGNORE INTO metadata VALUES ('usage_started_at',?)", (now(),)
            )
            await db.commit()
            self.restrict_access()

    async def query(self, sql: str, args: tuple = ()) -> list[dict[str, Any]]:
        async with self.connect() as db:
            cursor = await db.execute(sql, args)
            return [dict(row) for row in await cursor.fetchall()]

    async def execute(self, sql: str, args: tuple = ()) -> None:
        async with self.connect() as db:
            await db.execute(sql, args)
            await db.commit()

    async def event(self, session: str, kind: str, data: dict) -> None:
        await self.execute(
            "INSERT INTO events(session_id,at,kind,data) VALUES (?,?,?,?)",
            (session, now(), kind, json.dumps(data)),
        )

    async def agent_assets(self) -> list[dict]:
        from .agent_assets import BUILTIN

        rows = await self.query("SELECT * FROM agent_assets ORDER BY updated_at DESC LIMIT 100")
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
        rows = await self.query("SELECT * FROM agent_assets WHERE id=?", (asset_id,))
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
                    "UPDATE agent_assets SET profile=?,updated_at=? WHERE id=?",
                    (json.dumps(validated, ensure_ascii=False), date, asset_id),
                )
                if not cursor.rowcount:
                    raise ValueError("Agent asset does not exist or is built in")
            else:
                count = await (await db.execute("SELECT count(*) FROM agent_assets")).fetchone()
                if count and count[0] >= 100:
                    raise ValueError("Agent asset limit reached")
                asset_id = str(uuid.uuid4())
                await db.execute(
                    "INSERT INTO agent_assets VALUES (?,?,?,?)",
                    (asset_id, json.dumps(validated, ensure_ascii=False), date, date),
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
            cursor = await db.execute("DELETE FROM agent_assets WHERE id=?", (asset_id,))
            await db.commit()
            return cursor.rowcount > 0

    async def session_records(self, limit: int = 100) -> list[dict]:
        from .session_records import summarize_session

        sessions = await self.query(
            "SELECT * FROM sessions ORDER BY started DESC LIMIT ?", (limit,)
        )
        if not sessions:
            return []
        ids = tuple(session["id"] for session in sessions)
        placeholders = ",".join("?" for _ in ids)
        events = await self.query(
            f"SELECT * FROM events WHERE session_id IN ({placeholders}) ORDER BY id", ids
        )
        drafts = await self.query(
            f"SELECT * FROM drafts WHERE session_id IN ({placeholders}) ORDER BY rowid", ids
        )
        tickets = await self.query("SELECT * FROM tickets ORDER BY created")
        assets = await self.query("SELECT * FROM assets ORDER BY asset_id")
        session_events: dict[str, list[dict]] = {}
        for event in events:
            session_events.setdefault(event["session_id"], []).append(
                {**event, "data": json.loads(event["data"])}
            )
        return [
            summarize_session(
                session,
                session_events.get(session["id"], []),
                [draft for draft in drafts if draft["session_id"] == session["id"]],
                tickets,
                assets,
            )
            for session in sessions
        ]

    async def session_record(self, session_id: str) -> dict | None:
        from .session_records import summarize_session

        sessions = await self.query("SELECT * FROM sessions WHERE id=?", (session_id,))
        if not sessions:
            return None
        events = await self.query(
            "SELECT * FROM events WHERE session_id=? ORDER BY id LIMIT 2000", (session_id,)
        )
        events = [{**event, "data": json.loads(event["data"])} for event in events]
        drafts = await self.query(
            "SELECT * FROM drafts WHERE session_id=? ORDER BY rowid", (session_id,)
        )
        tickets = await self.query("SELECT * FROM tickets ORDER BY created")
        assets = await self.query("SELECT * FROM assets ORDER BY asset_id")
        return {
            "session": summarize_session(sessions[0], events, drafts, tickets, assets),
            "events": events,
            "event_limit": 2000,
        }

    async def operations_report(self) -> dict:
        records = await self.session_records(100)
        tickets = await self.query("SELECT * FROM tickets ORDER BY created DESC LIMIT 100")
        totals = (await self.query("SELECT count(*) AS n FROM sessions"))[0]
        ticket_count = (await self.query("SELECT count(*) AS n FROM tickets"))[0]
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

    async def create(self, session: str, draft_id: str, confirmed: bool) -> dict:
        if not confirmed:
            raise ValueError("Explicit confirmation is required")
        async with self.connect() as db:
            await db.execute("BEGIN IMMEDIATE")
            policy = await db.execute("SELECT enabled FROM tool_policy WHERE name='create_ticket'")
            enabled = await policy.fetchone()
            if not enabled or not enabled["enabled"]:
                raise ValueError("Ticket creation is disabled by local policy")
            cursor = await db.execute(
                "SELECT * FROM drafts WHERE id=? AND session_id=? AND presented=1",
                (draft_id, session),
            )
            draft = await cursor.fetchone()
            if not draft:
                raise ValueError("Draft must belong to this session and be presented first")
            cursor = await db.execute(
                "SELECT * FROM tickets WHERE fingerprint=? OR asset_id=?",
                (draft["fingerprint"], draft["asset_id"]),
            )
            existing = await cursor.fetchone()
            if existing:
                await db.commit()
                return {**dict(existing), "duplicate": True}
            ticket = {
                "id": f"MT-{uuid.uuid4().hex[:8].upper()}",
                "draft_id": draft_id,
                "asset_id": draft["asset_id"],
                "issue": draft["issue"],
                "urgency": draft["urgency"],
                "fingerprint": draft["fingerprint"],
                "created": now(),
            }
            await db.execute("INSERT INTO tickets VALUES (?,?,?,?,?,?,?)", tuple(ticket.values()))
            await db.commit()
            return {**ticket, "duplicate": False}

    async def tool_allowed(self, name: str) -> bool:
        rows = await self.query("SELECT enabled FROM tool_policy WHERE name=?", (name,))
        return bool(rows and rows[0]["enabled"])

    async def permissions(self) -> dict:
        from .policy import TOOL_POLICY

        rows = await self.query("SELECT * FROM tool_policy ORDER BY name")
        audit = await self.query("SELECT * FROM policy_audit ORDER BY id DESC LIMIT 20")
        return {
            "scope": "local workspace",
            "confirmation_required": True,
            "rules": [
                {
                    **TOOL_POLICY[row["name"]],
                    "name": row["name"],
                    "enabled": bool(row["enabled"]),
                    "updated": row["updated"],
                }
                for row in rows
            ],
            "audit": [{**row, "changes": json.loads(row["changes"])} for row in audit],
        }

    async def update_permissions(self, rules: dict) -> None:
        from .policy import TOOL_POLICY

        if not rules or any(
            name not in TOOL_POLICY or type(enabled) is not bool for name, enabled in rules.items()
        ):
            raise ValueError("Invalid tool policy")
        async with self.connect() as db:
            await db.execute("BEGIN IMMEDIATE")
            cursor = await db.execute("SELECT name,enabled FROM tool_policy")
            previous = {row["name"]: bool(row["enabled"]) for row in await cursor.fetchall()}
            changes = {
                name: {"before": previous[name], "after": enabled}
                for name, enabled in rules.items()
                if previous[name] != enabled
            }
            if changes:
                await db.executemany(
                    "UPDATE tool_policy SET enabled=?,updated=? WHERE name=?",
                    [(int(change["after"]), now(), name) for name, change in changes.items()],
                )
                await db.execute(
                    "INSERT INTO policy_audit(at,changes) VALUES (?,?)",
                    (now(), json.dumps(changes)),
                )
            await db.commit()

    async def record_usage(self, record: dict) -> None:
        values = (
            record["id"],
            record["session_id"],
            now(),
            record["provider"],
            record["model"],
            record["source"],
            record["outcome"],
            record["input_tokens"],
            record["output_tokens"],
            record["audio_input_seconds"],
            record["audio_output_seconds"],
            record["stt_ms"],
            record["llm_ms"],
            record["tts_ms"],
            record["tool_ms"],
            int(record["usage_complete"]),
        )
        await self.execute(
            "INSERT INTO usage_events VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) "
            "ON CONFLICT(id) DO NOTHING",
            values,
        )

    async def usage_report(self, days: int) -> dict:
        start = (datetime.now(UTC).date() - timedelta(days=days - 1)).isoformat()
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
        totals = (await self.query(f"SELECT {fields} FROM usage_events WHERE at>=?", (start,)))[0]
        providers = await self.query(
            f"SELECT provider,model,{fields} FROM usage_events "
            "WHERE at>=? GROUP BY provider,model ORDER BY input_tokens DESC",
            (start,),
        )
        daily = await self.query(
            "SELECT substr(at,1,10) AS day,count(*) AS turns,"
            "coalesce(sum(input_tokens),0) AS input_tokens,"
            "coalesce(sum(output_tokens),0) AS output_tokens "
            "FROM usage_events WHERE at>=? GROUP BY day ORDER BY day",
            (start,),
        )
        recent = await self.query(
            "SELECT * FROM usage_events WHERE at>=? ORDER BY at DESC LIMIT 80", (start,)
        )
        coverage = await self.query("SELECT value FROM metadata WHERE key='usage_started_at'")
        outcomes = await self.query(
            "SELECT outcome,count(*) AS count FROM usage_events WHERE at>=? GROUP BY outcome",
            (start,),
        )
        daily_models = await self.query(
            "SELECT provider,model,substr(at,1,10) AS day,"
            "coalesce(sum(input_tokens),0) AS input_tokens,"
            "coalesce(sum(output_tokens),0) AS output_tokens FROM usage_events "
            "WHERE at>=? GROUP BY provider,model,day ORDER BY day",
            (start,),
        )
        sources = await self.query(
            f"SELECT source,{fields} FROM usage_events WHERE at>=? GROUP BY source", (start,)
        )
        daily_sources = await self.query(
            "SELECT source,substr(at,1,10) AS day,coalesce(sum(input_tokens),0) AS input_tokens,"
            "coalesce(sum(output_tokens),0) AS output_tokens FROM usage_events "
            "WHERE at>=? GROUP BY source,day ORDER BY day",
            (start,),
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
