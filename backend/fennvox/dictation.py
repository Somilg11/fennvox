"""A mechanic says what was fixed, and Sarvam Dictate writes it as a clean note.

Dictate leaves out "um" and keeps only the corrected version when the speaker changes their mind.
The admin sees the text and can change it before the ticket is closed.
"""

import json

import httpx

MAX_AUDIO = 2 * 1024 * 1024
MAX_NOTE = 600
FORMATS = {"audio/webm": "webm", "audio/mp4": "mp4", "audio/ogg": "ogg", "audio/wav": "wav"}


class DictationError(ValueError):
    """A problem the admin can solve, in words for the page."""


async def write_note(client: httpx.AsyncClient, audio: bytes, kind: str, terms: list[str]) -> str:
    kind = kind.split(";")[0].strip().lower()
    if kind not in FORMATS:
        raise DictationError("This browser records in a format that cannot be read")
    if not audio or len(audio) > MAX_AUDIO:
        raise DictationError("Record up to 30 seconds")
    response = await client.post(
        "/v2/dictate",
        files={"file": (f"note.{FORMATS[kind]}", audio, kind)},
        data={
            "language_code": "auto",
            "mode": "codemix",
            "vocabulary": json.dumps([{"word": term} for term in terms], ensure_ascii=False),
        },
    )
    if response.status_code == 400:
        raise DictationError("Sarvam could not read this recording. Record up to 30 seconds")
    response.raise_for_status()
    text = response.json().get("text")
    if not isinstance(text, str):
        raise ValueError("Invalid dictation")
    if not text.strip():
        raise DictationError("No words were heard. Hold the phone closer and try again")
    return text.strip()[:MAX_NOTE]
