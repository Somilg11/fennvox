"""Machine manuals read by Sarvam Document AI. The admin sees the text before anything uses it."""

import asyncio
import io
import zipfile

import httpx

MAX_FILE = 10 * 1024 * 1024
MAX_TEXT = 40000
FINISHED = ("completed", "partially_completed")
# The file's own first bytes decide its type, not its name or what the browser claims.
KINDS = {
    b"%PDF-": ("manual.pdf", "application/pdf"),
    b"\x89PNG\r\n\x1a\n": ("manual.png", "image/png"),
    b"\xff\xd8\xff": ("manual.jpg", "image/jpeg"),
}


class ManualError(Exception):
    """Its message is written for the admin."""


def kind(data: bytes) -> tuple[str, str]:
    for start, found in KINDS.items():
        if data.startswith(start):
            return found
    raise ManualError("Use a PDF, PNG or JPEG file")


def unpack(archive: bytes) -> str:
    """The Markdown pages of a result, with a bound on what is unpacked."""
    with zipfile.ZipFile(io.BytesIO(archive)) as files:
        pages = [item for item in files.infolist() if item.filename.endswith(".md")]
        if sum(item.file_size for item in pages) > 4 * MAX_FILE:
            raise ValueError("Manual text is too large")
        return "\n\n".join(files.read(item).decode("utf-8", "replace") for item in pages).strip()


class ManualReader:
    def __init__(self, client: httpx.AsyncClient, storage: httpx.AsyncClient) -> None:
        self.client = client
        # Results come from a signed address elsewhere, which must never receive the API key.
        self.storage = storage

    async def start(self, data: bytes, language: str) -> str:
        name, mime = kind(data)
        response = await self.client.post(
            "/doc-ai/v1/job/parse",
            files={"file": (name, data, mime)},
            data={"language": language, "output_format": "md"},
        )
        if response.status_code in (400, 413, 422):
            raise ManualError("Sarvam could not open this file. Send up to 20 clear pages")
        response.raise_for_status()
        return str(response.json()["job_id"])

    async def text(self, job: str) -> str | None:
        """None while the manual is still being read."""
        response = await self.client.get(f"/doc-ai/v1/job/{job}/status")
        response.raise_for_status()
        status = response.json()["status"]
        if status in ("failed", "rejected"):
            raise ManualError("Sarvam could not read this file. Send up to 20 clear pages")
        if status not in FINISHED:
            return None
        link = await self.client.get(f"/doc-ai/v1/job/{job}/download-url")
        link.raise_for_status()
        result = await self.storage.get(link.json()["url"])
        result.raise_for_status()
        text = await asyncio.to_thread(unpack, result.content)
        if not text:
            raise ManualError("No text was found in this file")
        return text
