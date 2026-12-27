"""Ticket text in the reader's language, from Sarvam's Mayura model.

The board is public and refreshes every few seconds, so each text is translated once per language
and then kept. A failed translation shows the original words instead of an error.
"""

import asyncio
import hashlib
import logging
import time
from typing import Any, Literal

import httpx

from .company import Company

logger = logging.getLogger("fennvox.translation")
Language = Literal[
    "en-IN",
    "hi-IN",
    "bn-IN",
    "gu-IN",
    "kn-IN",
    "ml-IN",
    "mr-IN",
    "od-IN",
    "pa-IN",
    "ta-IN",
    "te-IN",
]
FIELDS = ("issue", "done_note")
# New texts per refresh. The rest follow on the next one, inside the provider's rate limit.
BATCH = 8
PAUSE = 60


def text_key(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


class Translator:
    def __init__(self, client: httpx.AsyncClient) -> None:
        self.client = client
        self.busy = asyncio.Lock()
        self.paused_until = 0.0

    async def translate(self, text: str, language: str) -> str:
        response = await self.client.post(
            "/translate",
            json={
                "input": text,
                "source_language_code": "auto",
                "target_language_code": language,
                "model": "mayura:v1",
            },
        )
        response.raise_for_status()
        body = response.json()
        # Text already in this language is left alone, except Hindi typed in English letters.
        if body.get("source_language_code") == language and (
            language == "en-IN" or not text.isascii()
        ):
            return text
        translated = body.get("translated_text")
        if not isinstance(translated, str) or not translated.strip() or len(translated) > 4000:
            raise ValueError("Invalid translation")
        return translated.strip()

    async def board(self, company: Company, board: dict[str, Any], language: str) -> dict[str, Any]:
        """The same board, with the reported words kept beside each translation."""
        tickets = [*board["open"], *board["done"]]
        texts = list(dict.fromkeys(t[f] for t in tickets for f in FIELDS if t[f]))
        known = await company.translations(language, [text_key(text) for text in texts])
        missing = [text for text in texts if text_key(text) not in known]
        if missing and not self.busy.locked() and time.monotonic() >= self.paused_until:
            async with self.busy:
                known.update(await self.add(company, missing[:BATCH], language))

        def shown(ticket: dict[str, Any]) -> dict[str, Any]:
            changes: dict[str, str] = {}
            for field in FIELDS:
                translated = known.get(text_key(ticket[field])) if ticket[field] else None
                if translated and translated != ticket[field]:
                    changes |= {field: translated, f"{field}_original": ticket[field]}
            return {**ticket, **changes}

        return {**board, **{part: [shown(t) for t in board[part]] for part in ("open", "done")}}

    async def add(self, company: Company, texts: list[str], language: str) -> dict[str, str]:
        results = await asyncio.gather(
            *(self.translate(text, language) for text in texts), return_exceptions=True
        )
        added = {
            text_key(text): result
            for text, result in zip(texts, results, strict=True)
            if isinstance(result, str)
        }
        if len(added) < len(texts):
            # Every open board asks again within seconds, so wait before the next attempt.
            self.paused_until = time.monotonic() + PAUSE
            failed = next(result for result in results if isinstance(result, BaseException))
            logger.warning("Translation failed: %s", type(failed).__name__)
        if added:
            await company.save_translations(language, added)
        return added
