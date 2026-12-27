<div align="center">
  <img src="frontend/public/brand/fennvox-mark.png" alt="Fennvox" width="76" />
  <h1>fennvox.</h1>
  <p><strong>Spoken reports. Verified action.</strong></p>
  <p>A multilingual voice-to-action workspace for frontline operations.</p>
  <p>Next.js · FastAPI · WebSockets · SQLite · Sarvam AI</p>
</div>

![Fennvox voice workspace with an illustrative maintenance conversation and approval workflow](frontend/public/illustrations/workspace-preview.webp)

## Overview

Fennvox helps warehouse and field-service teams report incidents through natural conversations in English, Hindi or Hinglish. Instead of generating a free-form incident summary, the engine resolves equipment against structured records, checks existing maintenance tickets, preserves the reported urgency, and prepares an evidence-backed draft. Creating a ticket requires explicit confirmation.

The built-in warehouse agent demonstrates a grounded operations workflow with synthetic equipment. Reusable, human-reviewed agent assets support informational conversations for other business contexts without granting external tool access.

## Features

| Capability | Description |
| --- | --- |
| Multilingual voice | English, Hindi and Hinglish input; Sarvam speech recognition and speech synthesis |
| Responsive conversations | Browser microphone capture, bounded utterances, interruption handling and ordered audio playback |
| Evidence-backed actions | Typed equipment lookup, existing-ticket checks and validated incident drafts |
| Human approval | Server-enforced confirmation, tool permissions and duplicate-ticket prevention |
| Agent assets | Create, review and save business-specific informational contexts through optional Groq authoring |
| Operations workspace | Incident history, actionable evidence and supervisor handover |
| Observability | Session transcripts, timing traces, reported model usage and tool outcomes |
| Inspectable engine | Pipeline topology, state machine, audio protocol and delivery gates |

Landing illustrations and sample analytics are explicitly illustrative. The live workspace displays its own recorded session data.

## Technology

- **UI:** Next.js, React, TypeScript, Tailwind CSS
- **Backend:** Python 3.11, FastAPI, asyncio, Pydantic
- **Transport:** WebSockets, AudioWorklet, Web Audio API, versioned PCM frames
- **Persistence:** SQLite
- **Sarvam:** Saaras v4 (speech-to-text), Sarvam 105B (tool decisions), Bulbul v3 (text-to-speech)
- **Optional:** Groq for agent-context authoring; Gemini, Groq or OpenAI-compatible language providers with local speech mode

## Architecture

```mermaid
flowchart LR
    A[Microphone / text] --> B[Browser AudioWorklet]
    B -->|PCM16 WebSocket| C[FastAPI session]
    A -->|Text input| C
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

`SARVAM_API_KEY` is required for Sarvam mode. Set the optional `GROQ_API_KEY` to enable AI-assisted agent asset authoring. Keep credentials server-side; never add them to client-side environment variables.

```bash
./scripts/dev.sh --sarvam
```

Open http://localhost:3000. The backend runs on loopback port 8000. Stop both services using Ctrl-C.

### Public address

Page metadata, the sitemap and social previews use `http://localhost:3000` by default. Before publishing the landing page, set its real address in `frontend/.env.local` and rebuild:

```dotenv
NEXT_PUBLIC_SITE_URL=https://your-domain.example
```

The landing page is indexable. `/playground` is marked `noindex` because it is a private local tool.

### Workspace

1. Choose an agent asset and a conversation language.
2. Start a voice or text session and submit an equipment incident.
3. Review the verified equipment, tool evidence and proposed ticket.
4. Confirm the draft to create a synthetic ticket, or modify the report before approving.
5. Inspect the saved transcript and outcome in Session history.

## Security and scope

Fennvox enforces exact Origin admission, a local session cookie, bounded WebSocket frames, typed arguments, tool permissions and per-draft confirmation. An active, presented draft is required before any ticket write. SQLite constraints prevent duplicate open tickets for the same synthetic equipment.

Every page sends a Content Security Policy, framing protection and a microphone-only Permissions Policy. API responses are never cached, request bodies are limited to 256 KiB, and the API schema is not published. The database is readable only by the account that runs the backend. The policy allows inline scripts because pages are prerendered; replace this with nonces before serving untrusted content.

A crash in one workspace view is contained to that view, so navigation and an active voice session continue.

Raw microphone audio is not stored locally by default. In Sarvam mode, completed speech, transcripts and response text are processed by the configured provider. Session transcripts, action evidence and usage records are retained locally.

The current release is a **local single-workspace prototype**, with synthetic equipment and tickets. Public multi-user hosting requires deployment-specific authentication, TLS, isolation, abuse protection and data-retention policies.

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
