"""SQLite operations. Synthetic equipment, session-scoped drafts and atomic creation."""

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

    async def initialize(self) -> None:
        Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        async with self.connect() as db:
            await db.executescript("""
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS assets (
              asset_id TEXT PRIMARY KEY, name TEXT, location TEXT, model TEXT, status TEXT);
            CREATE TABLE IF NOT EXISTS sessions (
              id TEXT PRIMARY KEY, started TEXT, ended TEXT, provider TEXT, model TEXT);
            CREATE TABLE IF NOT EXISTS events (
              id INTEGER PRIMARY KEY, session_id TEXT, at TEXT, kind TEXT, data TEXT);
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
