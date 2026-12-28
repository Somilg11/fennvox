<div align="center">
  <img src="frontend/public/brand/fennvox-mark.png" alt="Fennvox" width="76" />
  <h1>fennvox.</h1>
  <p><strong>Machine broken? Just say it.</strong></p>
  <p>A voice helpdesk for factories and warehouses, in Hindi, English or both.</p>
  <p>Next.js · FastAPI · WebSockets · SQLite · Sarvam AI</p>
</div>

![A company's ticket board beside the call page on a phone, with example tickets](frontend/public/illustrations/app-light-board-and-call.webp)

## Overview

A worker opens their company's link on a phone, gives a name and phone number, and presses **Start call**. Fennvox finds the machine, checks whether it already has an open ticket, reads the new ticket back and sends it only after a clear yes. The ticket appears on the company's board, where everyone can follow it and an admin marks it done.

| Page | Who | Sign-in |
| --- | --- | --- |
| `/report/<company>` | Workers: talk to the helpdesk | None |
| `/board/<company>` | Everyone in the company: open and finished tickets | None |
| `/admin` | Admins: finish tickets, read calls, manage machines, rules and settings | Email and password |

Every company has its own two links, machines, tickets, calls and rules. A phone number for each company is planned and will raise tickets on the same board.

## Features

| Capability | Description |
| --- | --- |
| Hindi, English and Hinglish | Sarvam speech recognition and speech synthesis |
| Natural calls | Workers can interrupt and correct the helper while it speaks |
| Grounded tickets | Only machines on the company's list, one open ticket per machine |
| Nothing without a yes | The server refuses a ticket the caller has not confirmed |
| Voice or text | The call opens on the voice orb; a Text tab shows the conversation and accepts typing |
| Simple questions | "How do I set the timer?" is answered from the machine's checked notes, with no ticket |
| Machine details | Add number, model and a few words, or a manual as PDF or photo; Sarvam reads it and drafts the rest for an admin to check |
| Board in your language | Tickets in English, Hindi or nine more Indian languages, with the reported words kept below |
| Your machine list | Upload Excel or CSV, or paste rows. Columns are matched, and nothing is saved before a preview |
| Your links | Admins change the call link, board link and helpline number under **Settings** |
| Known caller | The board shows who raised a ticket; only admins see the phone number |
| Light and dark | The call page and the public board have a toggle, and the browser remembers the choice. The admin dashboard is dark |
| Step-by-step guide | **Demo guide** walks an admin through the app, highlighting one part of the page at a time |

## Technology

- **UI:** Next.js, React, TypeScript, Tailwind CSS
- **Backend:** Python 3.11, FastAPI, asyncio, Pydantic
- **Transport:** WebSockets, AudioWorklet, Web Audio API, versioned PCM frames
- **Persistence:** SQLite
- **Sarvam:** Saaras v4 (speech-to-text), Sarvam 105B (tool decisions), Bulbul v3 (text-to-speech), Document AI (manuals), Mayura (ticket board translation), Prism (marks tickets that may be dangerous), Dictate (spoken repair notes), Token Factory with Gemma 4 (machine details)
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

Press Ctrl-C to stop it. Open http://localhost:3000 and choose **Add your company**. The sidebar of the admin page then shows the two links to share with your workers. A new company starts with four example machines. Under **Machines**, upload your own list (.xlsx, .csv or pasted cells with an ID, name and place) and remove the examples. IDs already on the list are updated, up to 1,000 machines per company. **Demo guide**, at the top of every admin page, explains each step.

### Teach the helper a machine

Open a machine under **Machines** and add its model and some notes, or choose **Read a manual** for a PDF or photo of up to 20 pages and 10 MB. With `SARVAM_API_KEY` set, Sarvam Document AI puts its text in the notes, and **Write details** drafts what it does, what workers call it, usual problems, questions to ask and simple how-to steps. The file, notes, name, place and current details are sent to Sarvam. Nothing is stored until you save.

The draft can be wrong about a specific model, so callers hear only the steps you tick as checked. When someone reports a fault, the helper first asks up to two of your questions and adds the answers to the ticket. During a call, the notes used for an answer are sent to the configured conversation provider.

### Read the board in another language

With `SARVAM_API_KEY` set, the ticket board has a language menu. Problems and repair notes are translated by Mayura, and the reported words stay below because a translation can be wrong. The browser remembers the choice. Each text is translated once per language and then kept in the database. Without a key, or when a translation fails, the board shows the original words. Buttons and headings stay in English.

With the same key, Sarvam Prism reads each new ticket once. When a fault sounds dangerous for people but was not reported as critical, the board says **May be dangerous**. The urgency stays as reported, and a missing mark does not mean that a machine is safe. When closing a ticket, an admin can choose **Speak** and say what was fixed for up to 30 seconds. Sarvam Dictate writes the note, and nothing is saved until **Mark done**.

The first company created on an existing database takes over the calls and tickets recorded before companies existed.

A company created before emails existed signs in with its company name in the email field, then adds an email under **Settings**.

### Developer mode

Set `FENNVOX_DEVELOPER_MODE=true` in `.env` and restart to show how the engine works. The admin sidebar gains the voice playground, analytics, usage, an overview and the engine architecture, the homepage gains its metrics section, and the guide adds a test call in the playground. When it is off, these views are hidden and the server answers 404 for their data. A production frontend reads this setting while it is built.

### Demo mode

Set `FENNVOX_DEMO_MODE=true` to publish the app for people to explore. The sign-in page shows a viewer account, **Add your company** is closed, and a sample factory with invented machines, calls and tickets is created. The viewer can open every page, but the server refuses every change. Viewers see only the sample calls and never a phone number. Visitors can call the sample factory; what they leave is deleted after about an hour, and the samples are renewed daily. Turn on developer mode as well to include the playground, analytics and architecture.

### Call limits

| Limit | Default | Setting |
| --- | --- | --- |
| Calls from one network address, then a one-hour pause | 5 | `FENNVOX_CALLS_PER_VISITOR` |
| Call time per day for the whole server, renewed at midnight UTC | 60 minutes | `FENNVOX_DAILY_CALL_MINUTES` |
| Longest call | 5 minutes, at most 15 | `FENNVOX_SESSION_SECONDS` |

People behind one internet connection share its calls, so raise the first limit for a real factory. Admins signed in to their own company skip it, but use the daily minutes. The address limit is off while the app only runs on `localhost`.

### Deploy

The `Dockerfile` runs the whole app in one container with a disk at `/data`. See [Deployment](docs/deploy.md) for settings, steps and backups.

### Phones and public addresses

Phone browsers only allow the microphone on `https` addresses. Put an `https` address in front of port 3000 (port 8000 stays private, because the frontend forwards calls and data to it), then set it in both places and restart:

```dotenv
# .env
FENNVOX_ORIGIN=http://localhost:3000,https://your-domain.example
# frontend/.env.local
NEXT_PUBLIC_SITE_URL=https://your-domain.example
```

> **Before sharing a public address:** anyone with a company link can start a call, and anyone who can open the site can create a company. Both use your Sarvam credits. The call limits above keep the cost down. Set `FENNVOX_ALLOW_SIGNUP=false` once your companies exist, and keep `FENNVOX_MAX_SESSIONS` low.

## Security and scope

- Company passwords are stored as salted scrypt hashes. Sign-in lasts 12 hours in a signed, HTTP-only cookie, and repeated guesses are slowed down. Changing the password signs out every other browser. There is no password reset yet.
- Every admin request is limited to the signed-in company. Company links contain a random part, so a board cannot be found by guessing a name. Anyone who has the link can read that board, and an admin can replace a leaked link. The helpline number is only displayed: Fennvox does not answer phone calls yet.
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
- [Deployment](docs/deploy.md)
- [Verification and acceptance](docs/verification.md)
- [Live acceptance procedure](docs/live-check.md)
- [UI and asset provenance](docs/ui-provenance.md)
- [Sarvam integration and project provenance](docs/HACKATHON.md)

## Third-party notices

See [asset and dependency notices](docs/licenses.md) for attribution.
