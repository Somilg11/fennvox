"""SQLite storage shared by every company: schema, accounts, call events and usage.

Anything that belongs to one company lives in company.py, behind a store bound to it.
"""

import contextlib
import json
import re
import secrets
import sqlite3
import unicodedata
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import TYPE_CHECKING, Any

import aiosqlite

if TYPE_CHECKING:
    from .company import Company

# A new company starts with these, so it can try a call before adding its own machines.
EXAMPLE_MACHINES = [
    ("CV-04", "Conveyor 04", "Packing line B"),
    ("FL-12", "Forklift 12", "Loading bay 2"),
    ("AC-07", "Air compressor 07", "Utility room"),
    ("DK-02", "Dock door 02", "North loading dock"),
]
TICKETS = """
CREATE TABLE tickets (
  id TEXT PRIMARY KEY, company_id TEXT, draft_id TEXT UNIQUE, asset_id TEXT NOT NULL,
  issue TEXT, urgency TEXT, fingerprint TEXT, created TEXT,
  raised_by TEXT, raised_phone TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','done')),
  done_at TEXT, done_by TEXT, done_note TEXT)"""


# Marks the company that demo mode shows to everyone, and the invented calls in it.
SAMPLE_COMPANY = "sample_company"
SAMPLE_CALLS = "sample-"

# The public address of each page is its own value, so an admin can change one of them.
LINKS = {"call": "call_link", "board": "board_link"}


def now() -> str:
    return datetime.now(UTC).isoformat()


def name_key(name: str) -> str:
    """Two spellings of one company name that differ only in case or spacing are the same."""
    return " ".join(unicodedata.normalize("NFKC", name).casefold().split())


async def columns(db: aiosqlite.Connection, table: str) -> set[str]:
    rows = await (await db.execute(f"PRAGMA table_info({table})")).fetchall()
    return {row["name"] for row in rows}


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
            CREATE TABLE IF NOT EXISTS companies (
              id TEXT PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
              password TEXT NOT NULL, created TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS machines (
              company_id TEXT NOT NULL, asset_id TEXT NOT NULL, name TEXT NOT NULL,
              location TEXT NOT NULL, details TEXT, PRIMARY KEY(company_id, asset_id));
            CREATE TABLE IF NOT EXISTS rules (
              company_id TEXT NOT NULL, name TEXT NOT NULL,
              enabled INTEGER NOT NULL CHECK(enabled IN (0,1)), updated TEXT,
              PRIMARY KEY(company_id, name));
            CREATE TABLE IF NOT EXISTS sessions (
              id TEXT PRIMARY KEY, started TEXT, ended TEXT, provider TEXT, model TEXT);
            CREATE TABLE IF NOT EXISTS events (
              id INTEGER PRIMARY KEY, session_id TEXT, at TEXT, kind TEXT, data TEXT);
            CREATE INDEX IF NOT EXISTS events_session ON events(session_id, id);
            CREATE TABLE IF NOT EXISTS drafts (
              id TEXT PRIMARY KEY, session_id TEXT, asset_id TEXT, issue TEXT,
              urgency TEXT, fingerprint TEXT, presented INTEGER DEFAULT 0);
            CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT);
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
            CREATE TABLE IF NOT EXISTS call_time (day TEXT PRIMARY KEY, seconds REAL NOT NULL);
            CREATE TABLE IF NOT EXISTS translations (
              company_id TEXT NOT NULL, language TEXT NOT NULL, text_key TEXT NOT NULL,
              text TEXT NOT NULL, PRIMARY KEY(company_id, language, text_key));
            CREATE INDEX IF NOT EXISTS usage_events_time ON usage_events(at);
            CREATE INDEX IF NOT EXISTS usage_events_session ON usage_events(session_id);
            """)
            await self.upgrade(db)
            self.restrict_access()

    @staticmethod
    async def upgrade(db: aiosqlite.Connection) -> None:
        """Bring a database from before companies and finished tickets up to date, or do nothing.

        Older rows keep an empty company until the first company is created and adopts them.
        """
        await db.execute("BEGIN IMMEDIATE")
        if "usage_complete" not in await columns(db, "usage_events"):
            await db.execute(
                "ALTER TABLE usage_events ADD COLUMN usage_complete INTEGER NOT NULL DEFAULT 0"
            )
        for table, names in {
            "companies": ("phone", "call_link", "board_link", "email", "admin_name"),
            "machines": ("details",),
            "sessions": ("company_id", "caller_name", "caller_phone"),
            "policy_audit": ("company_id",),
        }.items():
            existing = await columns(db, table)
            for name in names:
                if name not in existing:
                    await db.execute(f"ALTER TABLE {table} ADD COLUMN {name} TEXT")
        for link in LINKS.values():
            await db.execute(f"UPDATE companies SET {link}=id WHERE {link} IS NULL")
            await db.execute(f"CREATE UNIQUE INDEX IF NOT EXISTS one_{link} ON companies({link})")
        await db.execute("CREATE UNIQUE INDEX IF NOT EXISTS one_email ON companies(email)")
        await db.execute(
            "CREATE INDEX IF NOT EXISTS sessions_company ON sessions(company_id, started)"
        )
        existing = await columns(db, "tickets")
        if "company_id" not in existing:
            # The old table allowed one ticket per fault forever, but a repaired machine can
            # break again. SQLite cannot drop that constraint, so the table is rebuilt.
            if existing:
                await db.execute("ALTER TABLE tickets RENAME TO old_tickets")
            await db.execute(TICKETS)
            if existing:
                kept = "id,draft_id,asset_id,issue,urgency,fingerprint,created"
                await db.execute(f"INSERT INTO tickets({kept}) SELECT {kept} FROM old_tickets")
                await db.execute("DROP TABLE old_tickets")
            await db.execute(
                "CREATE UNIQUE INDEX one_open_ticket ON tickets(company_id, asset_id) "
                "WHERE status='open'"
            )
        if "risk" not in await columns(db, "tickets"):
            await db.execute("ALTER TABLE tickets ADD COLUMN risk REAL")
        await db.execute("INSERT OR IGNORE INTO metadata VALUES ('usage_started_at',?)", (now(),))
        await db.commit()

    async def query(self, sql: str, args: tuple = ()) -> list[dict[str, Any]]:
        async with self.connect() as db:
            cursor = await db.execute(sql, args)
            return [dict(row) for row in await cursor.fetchall()]

    async def execute(self, sql: str, args: tuple = ()) -> int:
        """Run one statement and return how many rows it changed."""
        async with self.connect() as db:
            cursor = await db.execute(sql, args)
            await db.commit()
            return cursor.rowcount

    async def saved_secret(self, key: str) -> str:
        """A random value that survives restarts, so a restart does not sign admins out."""
        await self.execute(
            "INSERT OR IGNORE INTO metadata VALUES (?,?)", (key, secrets.token_urlsafe(24))
        )
        return (await self.query("SELECT value FROM metadata WHERE key=?", (key,)))[0]["value"]

    async def add_company(
        self,
        name: str,
        password: str,
        email: str | None = None,
        admin_name: str | None = None,
        sample: bool = False,
    ) -> "Company":
        """Create a company from an already hashed password. Raises ValueError if it exists."""
        from .policy import TOOL_POLICY

        words = re.sub(r"[^a-z0-9]+", "-", name.casefold()).strip("-")[:30].strip("-")
        # The random part keeps a public board from being found by guessing company names.
        company_id = f"{words or 'company'}-{secrets.token_hex(4)}"
        async with self.connect() as db:
            await db.execute("BEGIN IMMEDIATE")
            others = await db.execute(
                "SELECT 1 FROM companies WHERE id NOT IN "
                "(SELECT value FROM metadata WHERE key=?) LIMIT 1",
                (SAMPLE_COMPANY,),
            )
            # The sample factory is public, so it must never take over older private records.
            first = not sample and not await others.fetchone()
            try:
                await db.execute(
                    "INSERT INTO companies(id,name,name_key,password,created,call_link,board_link,"
                    "email,admin_name) VALUES (?,?,?,?,?,?,?,?,?)",
                    (
                        company_id,
                        name,
                        name_key(name),
                        password,
                        now(),
                        company_id,
                        company_id,
                        email,
                        admin_name,
                    ),
                )
            except sqlite3.IntegrityError as exc:
                what = "email" if "companies.email" in str(exc) else "name"
                raise ValueError(f"A company with this {what} already exists") from None
            await db.executemany(
                "INSERT INTO machines(company_id,asset_id,name,location) VALUES (?,?,?,?)",
                [(company_id, *machine) for machine in EXAMPLE_MACHINES],
            )
            await db.executemany(
                "INSERT INTO rules VALUES (?,?,1,?)",
                [(company_id, tool, now()) for tool in TOOL_POLICY],
            )
            if sample:
                await db.execute(
                    "INSERT INTO metadata VALUES (?,?) "
                    "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                    (SAMPLE_COMPANY, company_id),
                )
            if first:
                for table in ("sessions", "tickets", "policy_audit"):
                    await db.execute(
                        f"UPDATE {table} SET company_id=? WHERE company_id IS NULL", (company_id,)
                    )
            await db.commit()
        return self.bind(company_id, name)

    def bind(self, company_id: str, name: str) -> "Company":
        from .company import Company

        return Company(self.path, company_id, name)

    async def linked(self, page: str, link: str) -> "Company | None":
        """The company behind a public call or board link."""
        rows = await self.query(f"SELECT id,name FROM companies WHERE {LINKS[page]}=?", (link,))
        return self.bind(rows[0]["id"], rows[0]["name"]) if rows else None

    async def account(self, email: str) -> dict[str, Any] | None:
        """Companies made before emails existed sign in with their name until they add one."""
        rows = await self.query(
            "SELECT * FROM companies WHERE email=? OR (email IS NULL AND name_key=?)",
            (email, name_key(email)),
        )
        return rows[0] if rows else None

    async def event(self, session: str, kind: str, data: dict) -> None:
        await self.execute(
            "INSERT INTO events(session_id,at,kind,data) VALUES (?,?,?,?)",
            (session, now(), kind, json.dumps(data)),
        )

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
