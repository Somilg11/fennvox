<div align="center">
  <img src="frontend/public/brand/fennvox-mark.png" alt="Fennvox" width="76" />
  <h1>fennvox.</h1>
  <p><strong>Machine broken? Just say it.</strong></p>
  <p>A voice helpdesk for factories and warehouses, in Hindi, English or both.</p>
  <p>Next.js · FastAPI · WebSockets · SQLite · Sarvam AI</p>
</div>

![A company's ticket board beside the call page on a phone, with example tickets](frontend/public/illustrations/product-preview.webp)

## Overview

A worker opens their company's link on a phone, gives a name and phone number, and presses **Start call**. Fennvox finds the machine, checks whether it already has an open ticket, reads the new ticket back and sends it only after a clear yes. The ticket appears on the company's board, where everyone can follow it and an admin marks it done.

| Page | Who | Sign-in |
| --- | --- | --- |
| `/report/<company>` | Workers: talk to the helpdesk | None |
| `/board/<company>` | Everyone in the company: open and finished tickets | None |
| `/admin` | Admins: finish tickets, read calls, manage machines and rules | Company name and password |

Every company has its own two links, machines, tickets, calls and rules. A phone number for each company is planned and will raise tickets on the same board.

## Features

| Capability | Description |
| --- | --- |
| Hindi, English and Hinglish | Sarvam speech recognition and speech synthesis |
| Natural calls | Workers can interrupt and correct the helper while it speaks |
| Grounded tickets | Only machines on the company's list, one open ticket per machine |
| Nothing without a yes | The server refuses a ticket the caller has not confirmed |
| Known caller | The board shows who raised a ticket; only admins see the phone number |

## Technology

- **UI:** Next.js, React, TypeScript, Tailwind CSS
- **Backend:** Python 3.11, FastAPI, asyncio, Pydantic
- **Transport:** WebSockets, AudioWorklet, Web Audio API, versioned PCM frames
- **Persistence:** SQLite
- **Sarvam:** Saaras v4 (speech-to-text), Sarvam 105B (tool decisions), Bulbul v3 (text-to-speech)
- **Optional:** Gemini, Groq or OpenAI-compatible language providers with local speech mode

## Architecture

```mermaid
flowchart LR
    A[Microphone] --> B[Browser AudioWorklet]
    B -->|PCM16 WebSocket| C[FastAPI session]
    C --> D[Saaras STT]
    D --> E[Sarvam 105B]
    C --> E
    E --> F[Pydantic-validated tools]
    F --> G[(SQLite equipment / tickets)]
    F --> H[Grounded response]
    H --> I[Bulbul TTS]
    I --> J[Web Audio playback]
    C -->|New utterance cancels previous response| J
```

The receiver continues accepting input while bounded asynchronous tasks transcribe, reason, execute typed tools and synthesize speech. Response epochs reject late audio after an interruption. The maintenance workflow uses four distinct tool contracts: equipment lookup, existing-ticket lookup, draft preparation and confirmed ticket creation.

In Sarvam mode, microphone frames are streamed to the local backend; completed utterances are sent through the Saaras REST API, and sentence audio is retrieved through Bulbul REST. This is not a partial-ASR or token-to-audio streaming claim. Model usage and timings are recorded where reported.

## Getting started

### Prerequisites

- macOS or Linux
- Python 3.11, Node.js 22.21+, npm, and [uv](https://docs.astral.sh/uv/)
- A [Sarvam API key](https://indus.sarvam.ai/)

### Installation

```bash
git clone https://github.com/Somilg11/fennvox.git
cd fennvox
./scripts/setup.sh --sarvam
```

Create `.env` from `.env.example` if it does not exist, then configure the server:

```dotenv
FENNVOX_PROVIDER=sarvam
FENNVOX_MODEL=sarvam-105b
SARVAM_API_KEY=your-sarvam-key
FENNVOX_LANGUAGE=en-IN
FENNVOX_SARVAM_STT_MODEL=saaras:v4
FENNVOX_SARVAM_TTS_MODEL=bulbul:v3
FENNVOX_SARVAM_SPEAKER=shubh
```

`SARVAM_API_KEY` is required for Sarvam mode. Keep credentials server-side; never add them to client-side environment variables.

```bash
./scripts/dev.sh --sarvam
```

Open http://localhost:3000 and choose **Add your company**. The sidebar of the admin page then shows the two links to share with your workers. A new company starts with four example machines; replace them under **Machines**. Stop everything using Ctrl-C.

The first company created on an existing database takes over the calls and tickets recorded before companies existed.

### Phones and public addresses

Phone browsers only allow the microphone on `https` addresses. Put an `https` address in front of port 3000 (port 8000 stays private, because the frontend forwards calls and data to it), then set it in both places and restart:

```dotenv
# .env
FENNVOX_ORIGIN=http://localhost:3000,https://your-domain.example
# frontend/.env.local
NEXT_PUBLIC_SITE_URL=https://your-domain.example
```

> **Before sharing a public address:** anyone with a company link can start a call, and anyone who can open the site can create a company. Both use your Sarvam credits. Set `FENNVOX_ALLOW_SIGNUP=false` once your companies exist, and keep `FENNVOX_MAX_SESSIONS` low.

## Security and scope

- Company passwords are stored as salted scrypt hashes. Sign-in lasts 12 hours in a signed, HTTP-only cookie, and repeated guesses are slowed down. There is no password reset yet.
- Every admin request is limited to the signed-in company. Company links contain a random part, so a board cannot be found by guessing a name. Anyone who has the link can read that board.
- The server checks the page's origin, frame sizes, tool arguments, company rules and the caller's confirmation before it writes a ticket.
- Every page sends a Content Security Policy, framing protection and a microphone-only Permissions Policy. The policy allows inline scripts because pages are prerendered; replace this with nonces before serving untrusted content.
- Microphone audio is not stored. In Sarvam mode, speech, transcripts and replies are processed by Sarvam. Names, phone numbers, transcripts and tickets stay in the local database, readable only by the account that runs the backend, until you delete them.

This release runs on one computer with one SQLite database. Large public hosting still needs per-visitor rate limits, backups and a data-retention policy.

## Development

```bash
uv pip install --python .venv/bin/python -r requirements-dev.lock
./scripts/check.sh
```

The checks cover backend tests, Ruff lint and formatting, Mypy, frontend tests, ESLint, TypeScript and the production build. Tests use synthetic records and mocked provider contracts without real API credentials.

## Documentation

- [Architecture and audio protocol](docs/summary.md)
- [Verification and acceptance](docs/verification.md)
- [Live acceptance procedure](docs/live-check.md)
- [UI and asset provenance](docs/ui-provenance.md)
- [Sarvam integration and project provenance](docs/HACKATHON.md)

## Third-party notices

See [asset and dependency notices](docs/licenses.md) for attribution.
