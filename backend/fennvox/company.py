"""Everything that belongs to one company: machines, tickets, calls and rules.

Calls and dashboards are given a store already bound to their company, so no caller has to
remember a filter and one company cannot reach the records of another.
"""

import json
import sqlite3
import uuid
from typing import Any

from .store import SAMPLE_CALLS, Store, name_key, now

MAX_MACHINES = 1000


class Company(Store):
    def __init__(self, path: str, company_id: str, name: str, viewer: bool = False) -> None:
        super().__init__(path)
        self.id = company_id
        self.name = name
        # Anyone can sign in as the viewer, so it never sees what other visitors said or their
        # phone numbers. Every query about calls starts from here.
        self.viewer = viewer
        self.calls = "sessions WHERE company_id=?"
        if viewer:
            self.calls += f" AND id LIKE '{SAMPLE_CALLS}%'"

    async def machines(self) -> list[dict[str, Any]]:
        rows = await self.query(
            "SELECT asset_id,name,location,details FROM machines WHERE company_id=? "
            "ORDER BY asset_id",
            (self.id,),
        )
        return [{**row, "details": json.loads(row["details"] or "{}")} for row in rows]

    async def save_machines(self, machines: list[dict[str, Any]]) -> dict[str, Any]:
        """Add new machines and update known ones, all or nothing. No details means keep them."""
        from .tools import asset_key

        added = 0
        async with self.connect() as db:
            await db.execute("BEGIN IMMEDIATE")
            cursor = await db.execute(
                "SELECT asset_id FROM machines WHERE company_id=?", (self.id,)
            )
            # A caller cannot say the difference between CV-04 and CV 04.
            known = {asset_key(row["asset_id"]): row["asset_id"] for row in await cursor.fetchall()}
            seen: set[str] = set()
            for machine in machines:
                key = asset_key(machine["asset_id"])
                if key in seen:
                    raise ValueError(f"{machine['asset_id']} is in the list twice")
                seen.add(key)
                added += key not in known
                await db.execute(
                    "INSERT INTO machines(company_id,asset_id,name,location,details) "
                    "VALUES (?,?,?,?,?) ON CONFLICT(company_id,asset_id) DO UPDATE SET "
                    "name=excluded.name,location=excluded.location,"
                    "details=COALESCE(excluded.details,details)",
                    (
                        self.id,
                        known.setdefault(key, machine["asset_id"]),
                        machine["name"],
                        machine["location"],
                        json.dumps(machine["details"], ensure_ascii=False)
                        if machine.get("details") is not None
                        else None,
                    ),
                )
            if len(known) > MAX_MACHINES:
                raise ValueError(f"A company can have up to {MAX_MACHINES} machines")
            await db.commit()
        return {
            "added": added,
            "updated": len(machines) - added,
            "machines": await self.machines(),
        }

    async def details(self) -> dict[str, Any]:
        rows = await self.query(
            "SELECT id,name,phone,call_link,board_link,email,admin_name FROM companies WHERE id=?",
            (self.id,),
        )
        return rows[0]

    async def update_details(self, changes: dict[str, str | None]) -> None:
        """Only names from the settings model reach this statement."""
        if "name" in changes:
            changes = {**changes, "name_key": name_key(changes["name"] or "")}
        try:
            await self.execute(
                f"UPDATE companies SET {','.join(f'{column}=?' for column in changes)} WHERE id=?",
                (*changes.values(), self.id),
            )
        except sqlite3.IntegrityError as exc:
            text = str(exc)
            what = "name" if "name_key" in text else "email" if "email" in text else "link"
            raise ValueError(f"Another company already uses this {what}") from None

    async def remove_machine(self, asset_id: str) -> bool:
        """Its past tickets stay on the board, under the machine ID."""
        return bool(
            await self.execute(
                "DELETE FROM machines WHERE company_id=? AND asset_id=?", (self.id, asset_id)
            )
        )

    async def start_call(self, session: str, provider: str, model: str, caller: dict) -> None:
        await self.execute(
            "INSERT INTO sessions(id,started,provider,model,company_id,caller_name,caller_phone) "
            "VALUES (?,?,?,?,?,?,?)",
            (session, now(), provider, model, self.id, caller.get("name"), caller.get("phone")),
        )

    async def tickets(self) -> list[dict[str, Any]]:
        rows = await self.query(
            "SELECT * FROM tickets WHERE company_id=? ORDER BY created", (self.id,)
        )
        return [{**row, "raised_phone": None} for row in rows] if self.viewer else rows

    async def open_ticket(self, asset_id: str) -> dict[str, Any] | None:
        """Without the phone number: a different caller hears about this ticket."""
        rows = await self.query(
            "SELECT id,asset_id,issue,urgency,created,status,raised_by FROM tickets "
            "WHERE company_id=? AND asset_id=? AND status='open'",
            (self.id, asset_id),
        )
        return rows[0] if rows else None

    async def session_records(self, limit: int = 100) -> list[dict]:
        from .session_records import summarize_session

        sessions = await self.query(
            f"SELECT * FROM {self.calls} ORDER BY started DESC LIMIT ?",
            (self.id, limit),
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
        tickets = await self.tickets()
        assets = await self.machines()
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

        sessions = await self.query(f"SELECT * FROM {self.calls} AND id=?", (self.id, session_id))
        if not sessions:
            return None
        events = await self.query(
            "SELECT * FROM events WHERE session_id=? ORDER BY id LIMIT 2000", (session_id,)
        )
        events = [{**event, "data": json.loads(event["data"])} for event in events]
        drafts = await self.query(
            "SELECT * FROM drafts WHERE session_id=? ORDER BY rowid", (session_id,)
        )
        tickets = await self.tickets()
        assets = await self.machines()
        return {
            "session": summarize_session(sessions[0], events, drafts, tickets, assets),
            "events": events,
            "event_limit": 2000,
        }

    async def ticket_board(self, private: bool = False) -> dict:
        """The public board shows the work and who raised it. Phone numbers are for admins."""
        fields = (
            "SELECT t.id,t.asset_id,m.name AS asset_name,m.location,t.issue,t.urgency,t.created,"
            f"t.status,t.done_at,t.done_by,t.done_note,t.raised_by,t.risk"
            f"{',t.raised_phone' if private and not self.viewer else ''} FROM tickets t "
            "LEFT JOIN machines m ON m.company_id=t.company_id AND m.asset_id=t.asset_id "
            "WHERE t.company_id=? AND "
        )
        return {
            "company": self.name,
            "open": await self.query(
                fields + "t.status='open' ORDER BY CASE t.urgency WHEN 'critical' THEN 0 "
                "WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,t.created",
                (self.id,),
            ),
            "done": await self.query(
                fields + "t.status='done' ORDER BY t.done_at DESC LIMIT 50", (self.id,)
            ),
        }

    async def translations(self, language: str, keys: list[str]) -> dict[str, str]:
        rows = await self.query(
            "SELECT text_key,text FROM translations WHERE company_id=? AND language=? "
            f"AND text_key IN ({','.join('?' * len(keys))})",
            (self.id, language, *keys),
        )
        return {row["text_key"]: row["text"] for row in rows}

    async def save_translations(self, language: str, texts: dict[str, str]) -> None:
        async with self.connect() as db:
            await db.executemany(
                "INSERT INTO translations VALUES (?,?,?,?) ON CONFLICT DO NOTHING",
                [(self.id, language, key, text) for key, text in texts.items()],
            )
            await db.commit()

    async def save_risk(self, ticket_id: str, risk: float) -> None:
        await self.execute(
            "UPDATE tickets SET risk=? WHERE company_id=? AND id=?", (risk, self.id, ticket_id)
        )

    async def finish_ticket(self, ticket_id: str, by: str, note: str) -> bool:
        """False when the ticket is unknown or someone already finished it."""
        return bool(
            await self.execute(
                "UPDATE tickets SET status='done',done_at=?,done_by=?,done_note=? "
                "WHERE company_id=? AND id=? AND status='open'",
                (now(), by, note or None, self.id, ticket_id),
            )
        )

    async def reopen_ticket(self, ticket_id: str) -> bool:
        """False when it is not finished, or the machine already has a newer open ticket."""
        try:
            return bool(
                await self.execute(
                    "UPDATE tickets SET status='open',done_at=NULL,done_by=NULL,done_note=NULL "
                    "WHERE company_id=? AND id=? AND status='done'",
                    (self.id, ticket_id),
                )
            )
        except sqlite3.IntegrityError:
            return False

    async def create(self, session: str, draft_id: str, confirmed: bool) -> dict:
        if not confirmed:
            raise ValueError("Explicit confirmation is required")
        async with self.connect() as db:
            await db.execute("BEGIN IMMEDIATE")
            policy = await db.execute(
                "SELECT enabled FROM rules WHERE company_id=? AND name='create_ticket'", (self.id,)
            )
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
                "SELECT * FROM tickets WHERE company_id=? "
                "AND (draft_id=? OR (asset_id=? AND status='open'))",
                (self.id, draft_id, draft["asset_id"]),
            )
            existing = await cursor.fetchone()
            if existing:
                await db.commit()
                return {**dict(existing), "duplicate": True}
            cursor = await db.execute(
                "SELECT caller_name,caller_phone FROM sessions WHERE id=?", (session,)
            )
            caller = await cursor.fetchone()
            ticket = {
                "id": f"MT-{uuid.uuid4().hex[:8].upper()}",
                "company_id": self.id,
                "draft_id": draft_id,
                "asset_id": draft["asset_id"],
                "issue": draft["issue"],
                "urgency": draft["urgency"],
                "fingerprint": draft["fingerprint"],
                "created": now(),
                "raised_by": caller["caller_name"] if caller else None,
                "raised_phone": caller["caller_phone"] if caller else None,
            }
            await db.execute(
                f"INSERT INTO tickets({','.join(ticket)}) VALUES ({','.join('?' * len(ticket))})",
                tuple(ticket.values()),
            )
            await db.commit()
            return {**ticket, "status": "open", "duplicate": False}

    async def tool_allowed(self, name: str) -> bool:
        rows = await self.query(
            "SELECT enabled FROM rules WHERE company_id=? AND name=?", (self.id, name)
        )
        return bool(rows and rows[0]["enabled"])

    async def permissions(self) -> dict:
        from .policy import TOOL_POLICY

        rows = await self.query("SELECT * FROM rules WHERE company_id=? ORDER BY name", (self.id,))
        audit = await self.query(
            "SELECT id,at,changes FROM policy_audit WHERE company_id=? ORDER BY id DESC LIMIT 20",
            (self.id,),
        )
        return {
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
            cursor = await db.execute(
                "SELECT name,enabled FROM rules WHERE company_id=?", (self.id,)
            )
            previous = {row["name"]: bool(row["enabled"]) for row in await cursor.fetchall()}
            changes = {
                name: {"before": previous[name], "after": enabled}
                for name, enabled in rules.items()
                if previous[name] != enabled
            }
            if changes:
                await db.executemany(
                    "UPDATE rules SET enabled=?,updated=? WHERE company_id=? AND name=?",
                    [
                        (int(change["after"]), now(), self.id, name)
                        for name, change in changes.items()
                    ],
                )
                await db.execute(
                    "INSERT INTO policy_audit(at,changes,company_id) VALUES (?,?,?)",
                    (now(), json.dumps(changes), self.id),
                )
            await db.commit()
