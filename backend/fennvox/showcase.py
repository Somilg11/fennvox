"""The sample factory that people with the public viewer sign-in explore in demo mode.

Its calls and tickets are invented and written again every day, so they never look old. Visitors
may call it too. What they leave is deleted after an hour: each machine takes one open ticket and
a viewer cannot close any, so the demo would otherwise fill up.
"""

import json
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

import aiosqlite

from .access import hash_password
from .company import Company
from .policy import TOOL_POLICY
from .store import SAMPLE_CALLS, SAMPLE_COMPANY, Store

NAME = "Sample Factory"
KEEP_VISITORS = timedelta(hours=1)
KEEP_SAMPLES = timedelta(hours=24)


def details(model: str, about: str, names: list[str], problems: list[str], **more: Any) -> dict:
    guides = [
        {"task": task, "steps": steps, "from_notes": True, "checked": True}
        for task, steps in more.get("guides", [])
    ]
    return {
        "model": model,
        "about": about,
        "other_names": names,
        "problems": problems,
        "questions": more.get("questions", []),
        "guides": guides,
    }


MACHINES: list[tuple[str, str, str, dict | None]] = [
    (
        "CV-04",
        "Conveyor 04",
        "Packing line B",
        details(
            "Acme BeltLine 200",
            "Moves packed boxes from the packing line to the dispatch dock.",
            ["badi belt", "बड़ी बेल्ट"],
            ["Belt slips when overloaded", "Grinding noise near the motor"],
            questions=["Is the belt still moving?"],
            guides=[
                (
                    "Change the belt speed",
                    "1. Wait until the belt is empty. 2. Turn the speed dial one step. "
                    "3. Watch the belt for one minute.",
                )
            ],
        ),
    ),
    (
        "SW-01",
        "Shrink wrapper",
        "Dispatch",
        details(
            "Acme SealPro 300",
            "Wraps loaded pallets in film before dispatch.",
            ["wrapping machine", "रैपिंग मशीन"],
            ["Film tears at the corner", "Turntable jerks when starting"],
            questions=["Is there a code on the display?"],
            guides=[
                (
                    "Set the wrap timer",
                    "1. Hold SET for 3 seconds until the display blinks. "
                    "2. Choose 10 to 90 seconds with the arrows. 3. Press SET once to save.",
                ),
                ("Clear message E12", "1. Load a new film roll. 2. Press RESET."),
            ],
        ),
    ),
    (
        "FL-12",
        "Forklift 12",
        "Loading bay 2",
        details(
            "Acme Lift 25E",
            "Electric forklift for pallets up to 2.5 tonnes.",
            ["forklift", "फोर्कलिफ्ट"],
            ["Battery drains early", "Fork drops slowly"],
            questions=["Is it blocking the bay?"],
        ),
    ),
    (
        "AC-07",
        "Air compressor 07",
        "Utility room",
        details(
            "Acme AirMax 15",
            "Supplies compressed air to the packing and filling lines.",
            ["compressor", "कंप्रेसर"],
            ["Air leak near the gauge", "Runs without stopping"],
            questions=["What does the pressure gauge show?"],
        ),
    ),
    (
        "FM-02",
        "Filling machine 02",
        "Filling line A",
        details(
            "Acme Fill 8",
            "Fills eight bottles at a time.",
            ["filler", "फिलिंग मशीन"],
            ["Bottles are not filled to the line", "Nozzle drips"],
            guides=[
                (
                    "Rinse the nozzles",
                    "1. Press STOP and wait for the light. 2. Choose RINSE. 3. Press START.",
                )
            ],
        ),
    ),
    ("DK-02", "Dock door 02", "North loading dock", None),
    ("LB-03", "Labeller 03", "Packing line A", None),
    ("CR-01", "Overhead crane 01", "Main hall", None),
]
HOUR = 1.0
DAY = 24.0
# Hours ago, caller, language, machine, urgency, first words, issue, repair (None: still open).
# An issue of None is a simple question, answered without a ticket.
CALLS: list[tuple[float, str, str, str, str, str, str | None, str | None]] = [
    (
        0.6 * HOUR,
        "Ravi",
        "hinglish",
        "CV-04",
        "high",
        "CV-04 se grinding noise aa rahi hai, urgency high hai.",
        "Grinding noise near the motor. The belt still moves.",
        None,
    ),
    (
        2.2 * HOUR,
        "Meena",
        "hi-IN",
        "AC-07",
        "critical",
        "कंप्रेसर AC-07 के गेज के पास से हवा निकल रही है। urgency critical है।",
        "गेज के पास से हवा निकल रही है, दबाव 4 बार पर है",
        None,
    ),
    (
        5 * HOUR,
        "Joseph",
        "en-IN",
        "DK-02",
        "normal",
        "Dock door 02 does not close fully. Normal urgency.",
        "Door stops a hand above the floor and does not close fully.",
        None,
    ),
    (
        7 * HOUR,
        "Ravi",
        "en-IN",
        "SW-01",
        "",
        "How do I set the timer on the shrink wrapper?",
        None,
        "Hold SET for 3 seconds until the display blinks. Choose 10 to 90 seconds with the "
        "arrows, then press SET once to save.",
    ),
    (
        1.1 * DAY,
        "Imran",
        "hinglish",
        "FL-12",
        "high",
        "Forklift 12 ki battery jaldi khatam ho rahi hai, urgency high.",
        "Battery drains within two hours after a full charge.",
        "Replaced one weak cell and checked the charger",
    ),
    (
        1.9 * DAY,
        "Lakshmi",
        "en-IN",
        "FM-02",
        "normal",
        "Filling machine 02 is not filling to the line. Normal urgency.",
        "Two bottles in each set are not filled to the line.",
        "Cleaned nozzles 3 and 4",
    ),
    (
        3.2 * DAY,
        "Meena",
        "hi-IN",
        "SW-01",
        "high",
        "रैपिंग मशीन SW-01 में फिल्म फट रही है। urgency high है।",
        "कोने पर फिल्म बार-बार फट रही है",
        "Changed the worn guide roller",
    ),
    (
        4.1 * DAY,
        "Joseph",
        "en-IN",
        "FM-02",
        "",
        "How do I rinse the nozzles on the filling machine?",
        None,
        "Press STOP and wait for the light. Choose RINSE, then press START.",
    ),
    (
        6.3 * DAY,
        "Ravi",
        "hinglish",
        "CV-04",
        "normal",
        "CV-04 ki belt slip ho rahi hai, urgency normal hai.",
        "Belt slips when the boxes are heavy.",
        "Tightened the belt and cleaned the drum",
    ),
    (
        8.5 * DAY,
        "Imran",
        "en-IN",
        "LB-03",
        "low",
        "Labeller 03 prints faint labels. Low urgency.",
        "Labels are printed too faint to scan.",
        "Changed the ribbon",
    ),
    (
        11 * DAY,
        "Lakshmi",
        "hi-IN",
        "FL-12",
        "critical",
        "फोर्कलिफ्ट FL-12 का फोर्क अपने आप नीचे आ रहा है। urgency critical है।",
        "फोर्क भार के साथ अपने आप नीचे आ रहा है",
        "Replaced the lift cylinder seal",
    ),
    # Called normal, though it can hurt someone: the safety check should mark it on the board.
    (
        1.4 * HOUR,
        "Imran",
        "en-IN",
        "CR-01",
        "normal",
        "The hook on overhead crane 01 slips down a little while it holds a load. Normal urgency.",
        "The hook slips down a little while it holds a load.",
        None,
    ),
]
SPOKEN = {
    "en-IN": ("I have the ticket ready. Is it right?", "Yes, send it", "Ticket {} is raised."),
    "hi-IN": ("टिकट तैयार है। क्या यह सही है?", "हाँ, भेज दीजिए", "टिकट {} बन गया है।"),
    "hinglish": ("Ticket taiyaar hai. Kya yeh sahi hai?", "Haan, bhej do", "Ticket {} ban gaya."),
}


class Showcase:
    def __init__(self, store: Store) -> None:
        self.store = store
        self.written: datetime | None = None

    async def company(self) -> Company | None:
        rows = await self.store.query(
            "SELECT id,name FROM companies WHERE id=(SELECT value FROM metadata WHERE key=?)",
            (SAMPLE_COMPANY,),
        )
        return self.store.bind(rows[0]["id"], rows[0]["name"]) if rows else None

    async def prepare(self) -> None:
        """Create the factory, renew its samples once a day and delete old visitor records."""
        company = await self.company()
        if company is None:
            # Nobody knows this password: the viewer sign-in is the only way in.
            password = hash_password(secrets.token_hex())
            name = NAME
            if await self.store.query("SELECT 1 FROM companies WHERE name=?", (NAME,)):
                name = f"{NAME} {secrets.token_hex(2)}"
            company = await self.store.add_company(name, password, sample=True)
        now = datetime.now(UTC)
        async with self.store.connect() as db:
            await db.execute("BEGIN IMMEDIATE")
            await forget(db, company.id, f"id NOT LIKE '{SAMPLE_CALLS}%'", now - KEEP_VISITORS)
            if self.written is None or now - self.written > KEEP_SAMPLES:
                await forget(db, company.id, f"id LIKE '{SAMPLE_CALLS}%'", now)
                await write(db, company.id, now)
                self.written = now
            await db.commit()


async def forget(db: aiosqlite.Connection, company: str, which: str, before: datetime) -> None:
    calls = f"SELECT id FROM sessions WHERE company_id=? AND {which} AND started<?"
    args = (company, before.isoformat())
    drafts = which.replace("id ", "coalesce(draft_id,'') ", 1)
    await db.execute(
        f"DELETE FROM tickets WHERE company_id=? AND {drafts} AND created<?",
        args,
    )
    for table in ("events", "drafts", "usage_events"):
        await db.execute(f"DELETE FROM {table} WHERE session_id IN ({calls})", args)
    await db.execute(f"DELETE FROM sessions WHERE id IN ({calls})", args)


async def write(db: aiosqlite.Connection, company: str, now: datetime) -> None:
    await db.execute("DELETE FROM machines WHERE company_id=?", (company,))
    await db.executemany(
        "INSERT INTO machines VALUES (?,?,?,?,?)",
        [
            (company, asset, name, place, json.dumps(more, ensure_ascii=False) if more else None)
            for asset, name, place, more in MACHINES
        ],
    )
    await db.executemany(
        "INSERT INTO rules VALUES (?,?,1,?) ON CONFLICT(company_id,name) DO UPDATE SET enabled=1",
        [(company, tool, now.isoformat()) for tool in TOOL_POLICY],
    )
    # A machine takes one open ticket, so a visitor's gives way to the sample.
    await db.executemany(
        "DELETE FROM tickets WHERE company_id=? AND asset_id=? AND status='open'",
        [(company, call[3]) for call in CALLS if call[6] and call[7] is None],
    )
    for index, call in enumerate(CALLS):
        await write_call(db, company, now, index, call)


async def write_call(
    db: aiosqlite.Connection, company: str, now: datetime, index: int, call: tuple
) -> None:
    hours, caller, language, asset, urgency, words, issue, answer = call
    session = f"{SAMPLE_CALLS}{index:02}"
    begun = now - timedelta(hours=hours)
    clock = begun

    async def event(seconds: float, kind: str, data: dict) -> None:
        nonlocal clock
        clock += timedelta(seconds=seconds)
        await db.execute(
            "INSERT INTO events(session_id,at,kind,data) VALUES (?,?,?,?)",
            (session, clock.isoformat(), kind, json.dumps(data, ensure_ascii=False)),
        )

    async def said(seconds: float, role: str, text: str) -> None:
        await event(seconds, "transcript", {"role": role, "text": text})

    async def tool(name: str, arguments: dict, result: dict) -> None:
        data = {"name": name, "ok": True, "outcome": "completed", "language": language}
        await event(0.4, "tool", {**data, "arguments": arguments, "result": result})

    async def turn(part: int, heard: float, spoken: float) -> None:
        vary = (index * 37 + part * 53) % 100
        timing = {
            "stt_ms": 380 + vary * 3,
            "llm_ms": 620 + vary * 6,
            "tts_ms": 410 + vary * 2,
            "tool_ms": 6 + vary % 9,
            "audio_input_seconds": heard,
            "audio_output_seconds": spoken,
        }
        tokens = {"input": 1500 + vary * 9, "output": 60 + vary}
        await event(
            1,
            "turn",
            {
                **timing,
                "first_audio_ms": 1500 + vary * 11,
                "language": language,
                "tokens": tokens,
                "usage_complete": True,
                "source": "microphone",
                "outcome": "completed",
            },
        )
        await db.execute(
            "INSERT INTO usage_events VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)",
            (
                f"{session}-{part}",
                session,
                clock.isoformat(),
                "sarvam",
                "sarvam-105b",
                "microphone",
                "completed",
                tokens["input"],
                tokens["output"],
                heard,
                spoken,
                timing["stt_ms"],
                timing["llm_ms"],
                timing["tts_ms"],
                timing["tool_ms"],
            ),
        )

    name, place = next((row[1], row[2]) for row in MACHINES if row[0] == asset)
    await event(0, "session_metadata", {"language": language})
    await event(6, "state_interval", {"state": "listening", "ms": 6000})
    await said(1, "user", words)
    machine = {"asset_id": asset, "name": name, "location": place}
    await tool(
        "lookup_equipment",
        {"asset_id": asset},
        {"equipment": [machine], "canonical_asset_id": asset, "outcome": "completed"},
    )
    await event(1, "state_interval", {"state": "thinking", "ms": 1400})
    if issue is None:
        await said(1, "assistant", answer)
        await turn(0, 4.2, 7.5)
        await event(8, "state_interval", {"state": "speaking", "ms": 7500})
    else:
        check, yes, raised = SPOKEN[language]
        ticket = f"MT-{0x7C41A0E2 + index * 0x1F3D59:08X}"
        draft = f"{SAMPLE_CALLS}draft-{index:02}"
        report = {"asset_id": asset, "issue": issue, "reported_urgency": urgency}
        await db.execute(
            "INSERT INTO drafts VALUES (?,?,?,?,?,?,1)",
            (draft, session, asset, issue, urgency, draft),
        )
        await tool("list_existing_tickets", {"asset_id": asset}, {"tickets": []})
        await tool("draft_ticket", report, {"draft": {"id": draft, **report}})
        await said(1, "assistant", check)
        await turn(0, 5.1, 3.4)
        await event(4, "state_interval", {"state": "speaking", "ms": 3400})
        await said(3, "user", yes)
        created = clock.isoformat()
        repaired = clock + timedelta(hours=2 + index % 5)
        await db.execute(
            "INSERT INTO tickets(id,company_id,draft_id,asset_id,issue,urgency,fingerprint,"
            "created,raised_by,status,done_at,done_by,done_note) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                ticket,
                company,
                draft,
                asset,
                issue,
                urgency,
                draft,
                created,
                caller,
                "done" if answer else "open",
                repaired.isoformat() if answer else None,
                "Asha" if answer else None,
                answer,
            ),
        )
        await tool(
            "create_ticket",
            {"draft_id": draft, "confirmation": True},
            {"ticket": {"id": ticket, "asset_id": asset, "duplicate": False}},
        )
        await said(1, "assistant", raised.format(ticket))
        await turn(1, 1.3, 2.6)
    await db.execute(
        "INSERT INTO sessions(id,started,ended,provider,model,company_id,caller_name) "
        "VALUES (?,?,?,'sarvam','sarvam-105b',?,?)",
        (session, begun.isoformat(), clock.isoformat(), company, caller),
    )
