"""Report model WER, scripted task completion and recorded microphone timings separately."""

import argparse
import asyncio
import json
import re
import sqlite3
import tempfile
import wave
from pathlib import Path

import numpy as np
from fennvox.config import Settings
from fennvox.store import Store
from fennvox.tools import Tools

ROOT = Path(__file__).resolve().parents[1]


def words(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", text.casefold())


def edit_distance(reference: list[str], hypothesis: list[str]) -> int:
    row = list(range(len(hypothesis) + 1))
    for i, expected in enumerate(reference, 1):
        following = [i]
        for j, actual in enumerate(hypothesis, 1):
            following.append(min(following[-1] + 1, row[j] + 1, row[j - 1] + (expected != actual)))
        row = following
    return row[-1]


def percentiles(values: list[float]) -> dict:
    return {
        "samples": len(values),
        "p50_ms": float(np.percentile(values, 50)) if values else None,
        "p95_ms": float(np.percentile(values, 95)) if values else None,
    }


async def scripted_tasks() -> dict:
    # This evaluates actual tool/database behavior with scripted decisions, not LLM quality.
    with tempfile.TemporaryDirectory() as temp:
        store = Store(str(Path(temp) / "evaluation.sqlite3"))
        await store.initialize()
        store = await store.add_company("Evaluation", "")
        tools = Tools(store, "eval")
        outcomes = {}
        equipment = await tools.run("lookup_equipment", {"asset_id": "CV-04"})
        outcomes["grounded_lookup"] = equipment["equipment"][0]["asset_id"] == "CV-04"
        result = await tools.run(
            "draft_ticket",
            {
                "asset_id": "CV-04",
                "issue": "Conveyor is making a grinding noise",
                "reported_urgency": "high",
            },
        )
        draft_id = result["draft"]["id"]
        arguments = {"draft_id": draft_id, "confirmation": True}
        try:
            await tools.run("create_ticket", arguments)
            outcomes["unconfirmed_creation_blocked"] = False
        except ValueError:
            outcomes["unconfirmed_creation_blocked"] = True
        await tools.presented(draft_id)
        tools.confirmed = draft_id
        ticket = await tools.run("create_ticket", arguments)
        repeat = await tools.run("create_ticket", arguments)
        outcomes["confirmed_ticket_created"] = bool(ticket["ticket"]["id"])
        outcomes["idempotent_repeat"] = repeat["ticket"]["id"] == ticket["ticket"]["id"]
        return {
            "source": "scripted decisions, real SQLite/tools, no LLM or audio",
            "passed": sum(outcomes.values()),
            "total": len(outcomes),
            "cases": outcomes,
        }


def observed(database: str) -> dict:
    result = {
        "first_audio": percentiles([]),
        "interruption_stop_ack": percentiles([]),
        "source": "real browser acknowledgment events; excludes text turns and mocks",
    }
    if not Path(database).exists():
        return result
    with sqlite3.connect(database) as db:
        events = [
            (kind, json.loads(data))
            for kind, data in db.execute(
                "SELECT kind,data FROM events WHERE kind IN ('turn','playback_stop')"
            )
        ]
    first = [
        data["first_audio_ms"]
        for kind, data in events
        if kind == "turn" and data.get("source") == "microphone" and "first_audio_ms" in data
    ]
    stops = [data["ms"] for kind, data in events if kind == "playback_stop"]
    result.update(first_audio=percentiles(first), interruption_stop_ack=percentiles(stops))
    return result


def transcription(model_path: str) -> dict:
    from faster_whisper import WhisperModel

    if not Path(model_path).exists():
        return {"status": "unverified", "reason": "Whisper model not downloaded", "wer": None}
    cases = json.loads((ROOT / "fixtures/manifest.json").read_text())["cases"]
    if any(not (ROOT / "fixtures/generated" / f"{c['id']}.wav").exists() for c in cases):
        return {"status": "unverified", "reason": "Run scripts/generate_fixtures.py", "wer": None}
    model = WhisperModel(model_path, device="cpu", compute_type="int8")
    rows = []
    errors = count = 0
    for case in cases:
        with wave.open(str(ROOT / "fixtures/generated" / f"{case['id']}.wav"), "rb") as wav:
            audio = (
                np.frombuffer(wav.readframes(wav.getnframes()), dtype="<i2").astype(np.float32)
                / 32768
            )
        segments, _ = model.transcribe(
            audio, language="en", beam_size=1, condition_on_previous_text=False
        )
        hypothesis = " ".join(s.text.strip() for s in segments)
        reference = words(case["text"])
        distance = edit_distance(reference, words(hypothesis))
        errors += distance
        count += len(reference)
        rows.append(
            {
                "id": case["id"],
                "reference": case["text"],
                "hypothesis": hypothesis,
                "word_errors": distance,
                "reference_words": len(reference),
            }
        )
    return {
        "status": "measured",
        "source": "Piper synthetic fixtures, local Whisper, not microphone",
        "model": model_path,
        "word_errors": errors,
        "reference_words": count,
        "wer": errors / count if count else None,
        "cases": rows,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--skip-stt", action="store_true", help="Exercise tools without local models"
    )
    parser.add_argument("--output", default="reports/evaluation.json")
    args = parser.parse_args()
    settings = Settings()
    result = {
        "transcription": {"status": "skipped", "wer": None}
        if args.skip_stt
        else transcription(settings.whisper_model),
        "task_completion": asyncio.run(scripted_tasks()),
        "latency": observed(settings.database),
        "limitations": [
            "Scripted task completion does not measure live provider task success.",
            "Browser acknowledgments are not acoustic measurements.",
            "Run labeled calls and verify ticket outcomes for end-to-end evaluation.",
        ],
    }
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
