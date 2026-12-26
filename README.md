# fennvox

**An evidence-first incident copilot for India’s frontline warehouse and field-service teams.**

fennvox turns Hindi, English or Hinglish fault reports into an auditable maintenance case: identify the equipment, check existing incidents, preserve the reported issue and urgency, review a draft, and create a synthetic ticket only after explicit confirmation. The flagship experience is a specialized operations desk. It also supports reusable, human-reviewed informational agent contexts, compiled with Groq and spoken through the selected runtime provider. The browser owns capture and ordered playback; FastAPI owns validated tools, cancellation and persistence.

**Verified on December 26:** the real Dia browser processed a Hinglish microphone turn; an isolated English text session exercised actual Sarvam tool decisions and guarded ticket creation in a disposable synthetic database; Hindi STT/TTS passed bounded API smoke checks. Full microphone-to-confirmed-ticket acceptance and distinct end-to-end coverage of every language still need the recorded live demo. No fabricated latency or accuracy claims. Landing previews and charts are clearly illustrative, not benchmark results.

![Illustrative Fennvox voice workspace with conversation, verified equipment and a draft requiring approval](frontend/public/illustrations/workspace-preview.webp)

**The experience:** multilingual conversations, evidence-backed incident intake, reviewed agent assets, session history, tool and usage analytics, permissions, and an inspectable voice-engine architecture.

## Why this workflow

[Sarvam Voice Agents](https://docs.sarvam.ai/voice-agents/introduction) already provides orchestration, tools, conversation logs and analytics. fennvox does not claim those platform capabilities are new or unavailable elsewhere. Its distinction is a specific frontline-maintenance workflow built on Sarvam speech and language APIs: evidence-backed asset resolution, correction-aware intake, explicit write approval, understandable incident history and a deterministic supervisor handover.

The context is deliberately constrained to synthetic equipment and local maintenance records. A technically executed lookup is not evidence of a match, a blocked draft is not a created incident, and a spoken request is not permission to write. The UI distinguishes these outcomes. Handover output summarizes recorded evidence; it does not dispatch technicians or claim a real maintenance job is open or closed.

## Sarvam integration

| Product | Configuration | Role |
| --- | --- | --- |
| Saaras STT | `saaras:v4` | Completed short utterance transcription, including code-mixed input |
| Sarvam LLM | `sarvam-105b` | Choose one validated tool operation per decision step |
| Bulbul TTS | `bulbul:v3`, speaker `shubh` | Speak grounded results and clarification prompts |

The adapter follows Sarvam's documented [speech-to-text](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe), [chat completions](https://docs.sarvam.ai/api-reference/chat/chat-completions-v1) and [text-to-speech](https://docs.sarvam.ai/api-reference/text-to-speech/convert) contracts. Sarvam mode does not require local Whisper, Silero or Piper weights. Older local-speech/provider configurations remain optional; there is no silent switch to another provider on failure.

**Streaming boundary:** browser PCM is streamed over the application's WebSocket. Saaras receives completed utterances through REST, and Bulbul returns sentence audio through REST. This implementation does not claim partial ASR, token-to-audio streaming or the Sarvam streaming-TTS API.

## Quickstart: one server-side key

Requirements: macOS or Linux, Python 3.11, Node.js 22.21 or newer, npm, [uv](https://docs.astral.sh/uv/getting-started/installation/) and internet access for Sarvam. Use headphones for interruption testing.

```bash
./scripts/setup.sh --sarvam
```

If `.env` does not exist, copy `.env.example` to `.env`. If it already exists, edit it without replacing your other settings. Set:

```dotenv
FENNVOX_PROVIDER=sarvam
FENNVOX_MODEL=sarvam-105b
SARVAM_API_KEY=your-sarvam-key
FENNVOX_LANGUAGE=en-IN
FENNVOX_SARVAM_STT_MODEL=saaras:v4
FENNVOX_SARVAM_TTS_MODEL=bulbul:v3
FENNVOX_SARVAM_SPEAKER=shubh
```

Create the key in [Sarvam's dashboard](https://indus.sarvam.ai/). `SARVAM_API_KEY` is the only credential required for this mode. The optional agent-context authoring flow uses `GROQ_API_KEY`; the runtime can use Sarvam without it. Never put it in a `NEXT_PUBLIC_*` variable, screenshot, fixture, commit or browser request. The backend attaches the documented `api-subscription-key` header. Restart the backend after changing environment settings.

```bash
./scripts/dev.sh --sarvam
```

Open [the homepage](http://localhost:3000), then [the playground](http://localhost:3000/playground). The backend listens on loopback port 8000. Keep the browser hostname `localhost`; do not mix it with `127.0.0.1`. Ctrl-C stops both services.

`setup.sh --sarvam` skips local voice dependency installation and weight downloads. `dev.sh --sarvam` selects Sarvam for this process without rewriting an existing `.env`. To check configuration without spending API credits, run:

```bash
FENNVOX_PROVIDER=sarvam FENNVOX_MODEL=sarvam-105b PYTHONPATH=backend .venv/bin/python scripts/doctor.py
```

This checks configuration, not live account authorization. Do not use `--check-provider` until you intend to make a real provider request.

The no-key landing preview is decorative and labeled as sample data. It is not a mock conversation or a fallback for an unavailable API. A real call requires a configured backend and microphone permission.

### Language selection

Choose the language before starting a call; selection is locked during an active call. Server options are `en-IN`, `hi-IN` and `hinglish`. The latter is an application mode for Hindi/English code mixing, not a BCP-47 language code. Language selection must match the active session; start a new call when changing it.

| Language | Fixtures | Verification |
| --- | --- | --- |
| English | Complete report, missing detail, correction, confirmation and negation | Mock/provider-contract and deterministic tool tests; real English text-to-tool-to-ticket acceptance in an isolated database; microphone demo pending |
| Hindi | Native-script reports and confirmation/negation examples | Mocked speech contracts and deterministic session safety tested; live Hindi TTS and synthetic-audio STT smoke passed; browser microphone flow pending |
| Hinglish | Roman-script code-mixed reports and corrections | Real Hinglish browser microphone turn with observed STT/LLM/TTS timing; full ticket confirmation demo pending |

Provider support is broader than these application targets. Other languages are not claimed as tested. See [multilingual fixtures](fixtures/multilingual.json) and the live checklist below.

## Three-minute demo

1. Open the playground, choose English, Hindi or Hinglish, then start the call and grant microphone permission.
2. Report a fault, for example: **“Conveyor 04 se grinding noise aa rahi hai. Urgency high hai.”**
3. Inspect the real lookup and existing-ticket results. The only assets in this synthetic warehouse are `CV-04`, `FL-12`, `AC-07` and `DK-02`.
4. Interrupt a spoken response with a correction. The engine invalidates the old response epoch and clears queued playback.
5. Review the asset, issue and reported urgency in the draft. Do not confirm if extraction is wrong.
6. Explicitly confirm the displayed draft using the confirmation control. Verify that a successful server result supplies the ticket ID.
7. End the call and inspect the saved transcript, tool trace, stage timing and usage coverage. Explain which data came from a real call.

Also test missing urgency and a negative response such as **“Ticket confirm mat karo.”** Neither should create a ticket. Prefer the explicit confirmation button in the recorded demo until spoken confirmation has been verified for the selected language.

There is one open ticket per asset in this small demo. Repeated reports return the existing ticket. To reset a local demonstration, stop the backend and back up or remove the local SQLite database and its WAL/SHM files. Removing them deletes local history and tickets.

## Architecture

```mermaid
flowchart LR
  A[Browser microphone] --> B[AudioWorklet: PCM16 16 kHz]
  B -->|FVX1 WebSocket frames| C[Bounded endpoint detector]
  C --> D[Saaras REST STT]
  D --> E[Sarvam LLM tool decision]
  E --> F[Pydantic argument validation]
  F --> G[(Synthetic SQLite equipment and tickets)]
  F --> H[Grounded multilingual response]
  H --> I[Bulbul REST TTS]
  I -->|Response epoch and PCM| J[Ordered browser playback]
  C -->|New speech cancels old epoch| J
```

The receiver continues accepting frames while a separate task transcribes, decides, executes tools and synthesizes speech. Cancellation stops cooperative work; response epochs reject late output. Model calls have bounded timeouts and invalid results do not become successful tool actions. A provider error is visible to the user rather than replaced with a canned success.

`lookup_equipment`, `list_existing_tickets`, `draft_ticket` and `create_ticket` are distinct typed contracts. Equipment facts and ticket IDs come from the database, not the LLM. Creation is guarded by the active presented draft, a separate confirmation grant and an atomic duplicate check. Changing a permission preset cannot bypass confirmation.

The private API uses an exact browser Origin, loopback admission, an HttpOnly session cookie, bounded sockets and resource limits. These local controls are not a hosted multi-user authentication system. Raw microphone audio is not persisted by default; transcripts, tool results and usage records are stored locally. In Sarvam mode, completed utterance audio, transcripts and response text leave the machine for the configured provider.

## Observability and verification

The workspace exposes STT, decision and TTS stage durations, playback acknowledgments, interruptions, tool outcomes and per-turn usage. Missing token reports remain unknown; interrupted/failed turns retain available usage with explicit coverage. Browser acknowledgments are not acoustic latency measurements. Decorative landing animation and sample charts never count as verification.

```bash
uv pip install --python .venv/bin/python -r requirements-dev.lock
./scripts/check.sh
```

Tests exercise real SQLite and transport code with mocked model/provider HTTP. They do not require a real API key. See [verification](docs/verification.md) for observed automated results and [live acceptance](docs/live-check.md) for device/provider checks. Current checks: 62 backend tests, Ruff lint and formatting, 27 frontend tests, ESLint, strict TypeScript and production build passed December 26. Backend Mypy is included in CI but unavailable in the local environment. The configured Sarvam account passed the bounded API smoke checks below; distinct English/Hindi/Hinglish browser voice coverage and recording quality still require the live acceptance flow.

### Real Sarvam smoke evidence

Three bounded requests succeeded outside the network sandbox using synthetic demo material:

| Request | Observed result | Single-request elapsed time |
| --- | --- | --- |
| Hindi TTS, `bulbul:v3` / `shubh` | 69,632 PCM bytes at 24 kHz | 0.63 s |
| Hindi STT, `saaras:v4` | The synthesized audio, downsampled to 16 kHz, returned “कन्वेयर 4 में खराबी है।” | 0.25 s |
| Streaming typed decision, `sarvam-105b` | A synthetic code-mixed report about Conveyor `CV-04`, grinding and high urgency returned `lookup_equipment` | 0.71 s |

These are individual smoke observations, not statistical or acoustic benchmarks. The earlier sandbox `ConnectError` was an environment limitation resolved by the external smoke run. No additional API calls were needed for documentation.

The real Dia browser loaded the playground and processed a Hinglish microphone turn (STT 630 ms, LLM 405 ms, TTS 1,027 ms, first audio 2,773 ms). An isolated English text session exercised verified lookup, existing-ticket check and draft through Sarvam, yielding zero tickets before confirmation and exactly one after. Simulated playback acknowledgments verified transport, not acoustic quality. These are single observations; full microphone-to-ticket and distinct language acceptance remain demo tasks.

### Connection diagnostics and text-only sessions

The playground reports the connection phase and WebSocket close code instead of replacing every failure with a generic lost-connection message. Code `1006` means the browser received no close frame; it does not by itself identify an authentication failure. Check backend reachability, browser local-network permissions and the exact Origin/cookie configuration. Authorization and loopback restrictions remain enforced.

The browser opens its default WebSocket on the frontend origin, for example `ws://localhost:3000/ws?language=en-IN`. A fixed external rewrite in `frontend/next.config.mjs` forwards `/ws` to `http://127.0.0.1:8000/ws`. The language query, original browser Origin and authorization cookie pass through; backend Origin, cookie, loopback, session and frame limits remain enforced. REST calls still use the configured API origin, defaulting to `http://localhost:8000`; the cookie is host-scoped, not port-scoped, so both default URLs use the same `localhost` cookie.

The earlier IPv4-only listener was a real mismatch, but independently confirming both IPv4/IPv6 listeners did not resolve Dia's direct WebSocket handshake failure. The same-origin proxy avoids that separate browser-to-port-8000 upgrade path. Restart the existing frontend once after adding the Next config; do not launch duplicate servers. The proxied path was subsequently verified in Dia, including a bounded large-cookie handshake and negative Origin/cookie tests. See the dated evidence in [HACKATHON.md](docs/HACKATHON.md).

Leave `NEXT_PUBLIC_API_URL` unset to use the default proxy. An explicit value, including `http://localhost:8000`, intentionally selects a direct WebSocket to that backend, with HTTP/HTTPS mapped to WS/WSS. Use this only when direct upgrades work and the backend's exact Origin and cookie policy match. There is no automatic direct fallback, cookie bypass or action replay.

**Start text session (no microphone)** creates a genuine authenticated WebSocket session and enables the existing transcript text box. It never requests microphone permission or creates an audio worklet. Text still invokes the configured provider and real TTS, uses credits, and retains the same tool validation and confirmation boundary. It is not an offline mock. Playback still requires browser audio support. Idle sessions send bounded heartbeat messages; automatic reconnect is intentionally avoided to prevent ambiguous replay or duplicated actions.

## Optional local speech and older providers

The earlier local mode uses Silero VAD, Faster Whisper and Piper with Gemini, Groq or OpenAI-compatible decisions. It requires local dependencies and weights. Follow `./scripts/setup.sh` for that mode, then set the selected provider, its server-side key and an available tool-capable model. Sarvam quickstart above deliberately skips local-weight downloads. No fallback happens automatically.

## Hackathon submission and deployment

Proposed track: **Open Initiative**. The pre-event baseline is commit `c12f6e4`, dated **2026-12-24 19:43:51 +05:30**. It contains the original local engine and UI. Sarvam integration and subsequent changes must be presented as the new work; prior code must not be relabeled as hackathon work. Eligibility for extending that baseline still needs confirmation from the organizers.

The [official FAQ](https://www.sarvam.ai/year-end-hackathon/faq) specifies the deadline as **00:00 IST on December 30, 2026**, meaning December 29 is the last full build day. The [event page](https://www.sarvam.ai/year-end-hackathon) requests a public repository and daily commits. Keep progress commits meaningful and dates honest. See [HACKATHON.md](docs/HACKATHON.md) for the remaining submission checklist and [DEMO.md](docs/DEMO.md) for the recording script and today's progress form.

No hosted demo or video URL is claimed yet. The backend needs a long-lived WebSocket-capable process; ordinary serverless frontend functions are not a substitute. Before public hosting, add reviewed user authentication, TLS, deployment-specific Origin/host controls, abuse limits and data retention controls. No deployment, repository visibility change or external post is part of local setup.

For a split-origin frontend, `NEXT_PUBLIC_API_URL` can point to a backend address, but changing that variable alone does not make the backend safe or accessible for public use. Its current local-only admission remains enforced.

## Source and licenses

The UI uses free MIT affectUI Button/Badge source with its notice retained, original local components and small Devicon stack marks. Model/API and redistribution terms are separate from application source. See [dependency/model notices](docs/licenses.md) and [UI provenance](docs/ui-provenance.md). No model weights or credentials belong in this repository.

### Verified Dia connection repair (December 26, 2026)

The real Dia browser reproduced close code 1006 even after dual-loopback and same-origin routing were confirmed. Sanitized local WebSocket diagnostics identified the underlying failure: `websockets.exceptions.SecurityError: line too long`, before application admission. Localhost browser cookies can accumulate across development apps; no actual cookie contents were inspected. The development launcher now uses a bounded 16 KiB handshake-line allowance, retains the original session and frame limits, and binds only IPv4/IPv6 loopback without Uvicorn’s single-socket reload supervisor. Restart the backend after source changes. The same-origin proxy and original authorization checks remain in place.

Verified in actual Dia: text-only session connected, listening, and text input enabled without requesting a microphone. A separate real proxied handshake with a synthetic 10,000-byte padding cookie successfully received ready/listening; missing authorization cookie and invalid Origin each returned HTTP 403. No additional provider calls were needed for these checks. Full microphone conversation, playback and distinct language acceptance still require end-to-end confirmation.

## Final operations iteration – December 26

- Real Dia microphone evidence: Hinglish input was transcribed and a measured speech reply was prepared. One observed turn reported STT 630 ms, LLM 405 ms, TTS 1,027 ms and first audio 2,773 ms. These are single observations, not latency benchmarks.
- The prior rejected drafting attempts were correctly blocked by the configured workspace policy: drafting and creation were disabled. No policy was bypassed or changed. In a disposable test database, a normalized synthetic asset report flows through one verified lookup, one existing-ticket check, then one guarded draft. A durable ticket is written only after confirmation. When draft permission is disabled, the flow stops and reports that reason.
- New authenticated Operations overview and Session history return real session/incident records. Dia verified five persisted sessions, one actual blocked case, zero tickets, recorded timing, a handover panel and drill-down to the historical session. The desk does not represent a created ticket as a completed repair. Older language metadata may be unknown.
- Validation: 58 backend tests, 26 frontend tests, Ruff checks/formatting, ESLint, strict TypeScript and isolated frontend production build. No paid services or extra real Sarvam calls were needed for this iteration.
- Final live demo still needs explicit permission setup (enable draft/create in the local Permissions screen if intended), one end-to-end synthetic confirmed ticket, distinct language verification as desired, baseline reuse confirmation, public repository/demo/video and final submission. Nothing is published automatically.

### Real Sarvam isolated action acceptance

A final live synthetic report with a disposable SQLite database exposed a misformatted model lookup. Fennvox now detects complete, unique known asset identifiers in technician text and canonicalizes the lookup instead of trusting model formatting. The corrected live English text turn produced verified `lookup_equipment`, `list_existing_tickets` and `draft_ticket` success in 6.17 seconds. Ticket count was **0** before explicit test confirmation and **1** after confirmation. The temporary operations report showed one confirmed ticket and no pending or blocked cases. The engine generated 39 audio chunks; simulated playback acknowledgments verified transport orchestration, not audible quality. The temporary database was removed and the user's actual demo database remained unchanged. Earlier Hinglish microphone evidence and Hindi STT/TTS smoke were separately observed.

## Agent assets: compile a voice context from a conversation

The **Agent assets** workspace lets you describe an assistant in ordinary language. Choose a factory helpdesk, receptionist, consultant, support, or custom role. Groq GPT-OSS 20B compiles the description into an editable asset with a role, purpose, greeting, verified knowledge and boundaries. Its questions guide up to six authoring turns; nothing is saved until the user selects Save asset. A manual editor is available as well.

- Add `GROQ_API_KEY` to the server environment for authoring (existing key is used); the optional `FENNVOX_ASSET_BUILDER_MODEL` defaults to `openai/gpt-oss-20b`. Groq's [strict structured outputs](https://console.groq.com/docs/structured-outputs) and server schema validation protect the draft contract, not factual accuracy. Review all facts. Never include secrets or private customer information in the description.
- In Playground, select the saved asset **before** starting a voice or text session. The session pins a snapshot of its reviewed profile. Sarvam STT, conversational LLM and TTS run the same local audio transport; short custom-agent replies disable reasoning on Sarvam 105B per [Sarvam V2 guidance](https://docs.sarvam.ai/api/token-factory/chat-completions).
- Custom assets are informational and context-guided only. They cannot invoke the warehouse tools, make real bookings, send messages, access another profile or dispatch maintenance work. The built-in Warehouse maintenance asset retains its proven confirmation-gated ticket workflow.
- Session history identifies the agent asset; the incident desk only treats maintenance sessions as incidents.

Verified with synthetic material: Groq produced a strict valid receptionist profile and clarifying questions; a separate real Sarvam custom-profile request answered the provided office hours, produced 17 audio chunks, and invoked zero tools or tickets. Dia rendered the authoring draft, editable facts, questions and playground selector. No generated test asset was saved in the real workspace.
