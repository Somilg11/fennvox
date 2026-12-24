# fennvox

A laptop voice engine for a synthetic warehouse maintenance desk. Built with FastAPI, asyncio, WebSockets, local speech models, and a Next.js playground. The supplied fennec logo is used throughout the UI.

The implementation owns audio transport, endpoint detection, response cancellation, playback ordering, conversation state, and tool execution. It does not use managed voice orchestration, telephony, or pretrained demo replies.

**Verification status:** automated tests and production frontend compilation have been run. A real microphone/provider/Piper session has **not** been verified in this environment. Local port binding is blocked, the configured voice models and Piper are unavailable, and outbound DNS/API access is blocked. A Groq key is now present and selected, but its validity could not be checked. This is an implemented MVP awaiting the live acceptance check below, not a claim that the full voice acceptance criterion has passed. See [verification results](docs/verification.md).

## Local setup

Use macOS or Linux, Python 3.11, Node.js 22.21 or newer, npm, and [uv](https://docs.astral.sh/uv/getting-started/installation/). The initial model download needs internet access and several hundred MB of disk space. No model training is performed.

```bash
./scripts/setup.sh
```

Setup creates `.venv`, installs pinned dependencies, runs `npm ci`, creates `.env` if absent, downloads pretrained models, and generates labeled synthetic audio fixtures. Model loading happens once during backend startup. Install may require compiler tools if a compatible native wheel is unavailable.

Edit `.env` locally. Credentials never belong in frontend variables:

```dotenv
FENNVOX_PROVIDER=gemini
FENNVOX_MODEL=gemini-2.5-flash
GEMINI_API_KEY=your-key
```

For Groq, set `FENNVOX_PROVIDER=groq`, `FENNVOX_MODEL` to a tool-capable model available in your account, and `GROQ_API_KEY`. Optional OpenAI uses `FENNVOX_PROVIDER=openai` and `OPENAI_API_KEY`. Set the model explicitly when changing provider. Model availability and free quotas depend on the provider; the project requires no paid infrastructure and makes no unlimited-free-provider claim.

```bash
./scripts/dev.sh
```

Open **http://localhost:3000** for the landing page, then **http://localhost:3000/playground** for the application. Keep the `localhost` hostname for both browser and API; do not mix `127.0.0.1` with `localhost`. The API listens on loopback port 8000. Restart the backend after changing `.env`. End Call and Ctrl-C release the session and stop both services.

`requirements.lock` pins the installed Python core, STT, VAD runtime and test environment. `requirements-voice.lock` pins the Piper runtime. `requirements-dev.lock` pins the type checker. `frontend/package-lock.json` pins the frontend graph. Python locks are exact-version requirements, not universal artifact-hash locks; wheels and supported platforms can differ. The lock set was checked on Apple Silicon, Python 3.11. A fresh online installation, Piper installation and Linux portability remain unverified here.

## Interface

The homepage uses cropped excerpts of the actual product components rather than full dashboard pages. Pipeline, State machine, Audio contract and Roadmap share one selectable engine window; Analytics and Usage appear in separate aligned cards. Expandable capability panels explain local speech, interruption and confirmed writes. The header contains only the logo and Open playground button. Each bounded preview keeps the product at native scale and fades at the right and bottom edges. The engine preview, view selectors and capability expanders remain interactive. Metrics previews are read-only and use clearly labeled illustrative sample data. Analytics and Usage remain separate, joined by compact Session history, Tool activity and Permissions explorers. The landing policy preview is illustrative. The workspace displays and enforces its own recorded policy. Native scroll reveals respect reduced motion without drifting the cards. A smaller unboxed particle orb sits in normal document flow beneath the hero copy, so scrolling reveals the complete sphere, and automatically cycles Idle, Listening, Thinking and Speaking every five seconds while visible. It has no preview controls or energy slider and does not create audio or measurements. The explicit Start a conversation action uses the real engine and microphone permission; provider inference never starts from the decorative animation. The application at `/playground` uses compact readable typography and controls, an audio-reactive voice orb, an expandable agent-status island, inspectable tool-call cards, a ticket approval panel, and state-driven thinking indicators. The particle-sphere orb has four real session states: Idle, Listening, Thinking and Speaking. It morphs into a ring during processing, reacts to measured microphone levels while listening, and ripples with measured playback levels while speaking. It does not synthesize audio levels. Reduced motion uses one still frame per state; offscreen/hidden animation is paused. A separate, clearly labelled [orb preview](http://localhost:3000/playground/orb-preview) lets you inspect all four visual states without models, microphone capture or analytics. Its amplitude slider is simulated preview input only.

The interface combines affectUI's free MIT Button and Badge source with original implementations of publicly documented agent and approval patterns. The dashboard follows the supplied visual references: compact type, neutral surfaces, inset panels and charts from recorded data. The sidebar remains fixed; only the right content pane scrolls. No package, paid source or new frontend dependency was installed. See [UI provenance](docs/ui-provenance.md).

## Demo

1. Use headphones. Click **Start call** and explicitly allow microphone access.
2. Say: “Conveyor 04 is making a grinding noise. This is high urgency.”
3. The engine looks up the asset, checks existing tickets, and gathers any missing issue or urgency details.
4. While the agent responds, speak a correction. The previous response is cancelled and queued playback is cleared.
5. Review the proposed asset, issue and urgency. Say **“confirm ticket”** or click **Confirm ticket**.
6. A successful create tool result supplies the actual ticket ID. Repeating confirmation returns the same ticket.
7. End the call. Inspect **Session history** and **Analytics**.

Available synthetic assets: `CV-04` Conveyor 04, `FL-12` Forklift 12, `AC-07` Air compressor 07, and `DK-02` Dock door 02. A missing-detail example is “The forklift needs attention.” The assistant should ask for the fault and reported urgency. “Do not confirm ticket” must not create anything.

The text input uses the same response and tool pipeline after bypassing VAD/STT. It still requires a ready voice session. Its timings are labelled as text and excluded from microphone latency percentiles. Equipment cards populate this input; they do not execute tools.

There is one open ticket per asset in this deliberately small demo. Subsequent reports return the existing ticket, even if the issue is paraphrased. There is no ticket-resolution workflow. To repeat the demo from a clean warehouse, stop the backend and remove your local `data/fennvox.sqlite3`, `-wal`, and `-shm` files. This deletes local history and tickets.

## Architecture

```mermaid
flowchart LR
  A[Microphone] --> B[AudioWorklet / FIR resampler]
  B -->|sequenced PCM16 / WebSocket| C[Bounded input queue]
  C --> D[Silero VAD / endpoint detector]
  D --> E[Faster Whisper worker]
  E --> F[Session response task]
  F --> G[Gemini / Groq / optional OpenAI]
  G -->|streamed typed decisions| H[Pydantic tool boundary]
  H --> I[(SQLite synthetic warehouse)]
  H --> J[Grounded sentence renderer]
  J --> K[Piper worker]
  K -->|response ID / PCM / sample rate| L[Ordered browser playback]
  D -->|speech start / cancel epoch| F
  D -->|clear queued playback| L
```

The receive task continues accepting microphone frames while a separate response task transcribes, calls the provider, executes tools, and synthesizes speech. SQLite uses `aiosqlite`; network calls use the async OpenAI-compatible client. Native VAD, Whisper and Piper inference each use a dedicated single-worker executor. ONNX VAD weights are shared, with separate recurrent state and context per session. Whisper and Piper handles are warmed once and reused.

Cancellation cannot kill an already executing native inference call. Cancelling the awaiting task invalidates its response epoch and cancels queued futures; any late native result is discarded. Worker count remains fixed, so interruptions do not spawn unlimited inference threads.

### Grounded speech and streaming tradeoff

The provider streams **typed tool decisions**, not unrestricted spoken prose. The server assembles a bounded tool call, validates it, executes it, and renders verified results into sentence-sized Piper input. The next sentence can be synthesized while previously emitted audio plays. This deliberately prioritizes truthful equipment facts and action results over token-by-token free-form speech. The MVP does **not** stream arbitrary LLM text directly into TTS before validation.

Clarifications are a finite `ask(field)` speech act: asset, issue, urgency, confirmation, or clarification. The four business tools remain distinct. Equipment names, locations and recorded status come exclusively from lookup results. Creation claims and ticket IDs come exclusively from successful database results. Issue extraction and choosing the next action remain LLM-dependent and require live evaluation. The technician reviews the extracted issue and urgency before creation.

A response permits at most five decision steps and 650 output tokens per provider request. History retains at most 32 messages at turn boundaries, trimming complete user/tool groups. Prompts instruct the model to ask for missing information and never infer urgency. Only server validation and transaction guards authorize actions.

## Audio protocol

Protocol version `FVX1`. One socket carries ordered control JSON and client binary audio. The browser awaits `ready` before sending frames.

| Direction | Message | Contract |
| --- | --- | --- |
| Client to server | Binary frame | Exactly 1,036 bytes: 12-byte header, then 512 mono PCM16 samples |
| Header | `<4sII` little endian | Magic `FVX1`, uint32 sequence starting at zero, uint32 sample rate `16000` |
| Server to client | `ready` | Session ID, 16,000 Hz input rate, 512 frame samples |
| Server to client | `state`, `transcript`, `tool`, `draft`, `ticket`, `error`, `latency` | JSON events with increasing `event_seq` and current `response_id` |
| Server to client | `audio` | `chunk_id`, `response_id`, actual Piper `sample_rate`, base64 little-endian PCM16 |
| Server to client | `clear` | Stop all scheduled sources, discard queued audio and timers, adopt the new response epoch |
| Client to server | `played` | `chunk_id`, `response_id`, sent at AudioBufferSource `onended` |
| Client to server | `playback_started` | Current response ID, sent when the first scheduled buffer starts |
| Client to server | `playback_stopped` | Current response ID and `had_audio`, acknowledgment after clearing browser sources |
| Client to server | `text` | `text` string, 1 to 1,000 characters |
| Client to server | `confirm` | Current `draft_id`; the socket already identifies the session |
| Client to server | `end`, `ping` | Graceful termination or heartbeat; server replies `pong` |

AudioWorklet captures at the actual AudioContext rate, averages channels, and continuously resamples with a 32-tap windowed-sinc FIR. Phase and ring-buffer history survive render quanta, including 44.1 kHz fractional ratios. It clips to PCM16 and emits 32 ms frames. A zero-gain output keeps the worklet running without monitoring the microphone through speakers. Backend resampling utilities use polyphase filtering for fixture ingestion.

Server VAD uses 512-sample windows, start threshold 0.6, and a 0.4 continuation threshold. Defaults: 256 ms pre-roll, 640 ms end silence, 20-second maximum utterance. At least three voiced frames are needed for a completed utterance. Silence boundaries round up to whole 32 ms frames. Long speech is split at the duration bound. The very first VAD-positive frame triggers barge-in immediately, so short noise can interrupt even when it never becomes a transcribed utterance.

Whisper produces final transcripts only. There are no provisional transcript claims. Audio remains in bounded memory until inference and is not persisted.

Piper audio is divided into at most 32,000 PCM bytes per outgoing chunk. The browser constructs AudioBuffers with the transmitted source rate; Web Audio handles output-device resampling. Buffers schedule sequentially on the AudioContext clock with 20 ms initial headroom. At most four chunks can be outstanding, typically less than three seconds at 22,050 Hz. Playback acknowledgments release backpressure. `clear` stops scheduled AudioBufferSources and cancels playback timers. Both sides reject stale response IDs. A VAD barge-in invalidates the old response before the next utterance completes.

Browser echo cancellation and noise suppression are requested, not guaranteed. Test with headphones. Speaker feedback can still trigger VAD; there is no claim of perfect echo suppression or hardware loopback cancellation.

## State machine and failure handling

```mermaid
stateDiagram-v2
  idle --> listening: ready
  listening --> transcribing: completed utterance
  transcribing --> thinking: final text
  thinking --> speaking: first synthesized chunk
  speaking --> thinking: next tool decision
  speaking --> listening: playback drained
  thinking --> interrupted: user speech
  speaking --> interrupted: user speech
  transcribing --> interrupted: user speech
  interrupted --> listening: clear and capture
  thinking --> error: timeout or provider failure
  transcribing --> error: inference failure
  speaking --> error: synthesis or playback timeout
  error --> listening: report and recover
  listening --> idle: close
```

`state` describes the active response phase, while microphone input remains open in every connected state. The browser also displays a connection-only `connecting` state. Provider and inference errors are surfaced without secrets, recorded with an error class, and return the session to listening. Provider retries are disabled to avoid accidental repeated actions; the next user turn can retry. Calls have a 25-second provider timeout, 20-second sentence-synthesis timeout, 15-second playback acknowledgment timeout, 90-second overall turn timeout, and 900-second session limit.

Reconnect is explicit: Start call after a dropped connection creates a new isolated session. Previous transcripts stay in history. Socket sequence numbers restart; drafts and confirmation grants are never replayed into a new session. This MVP does not resume in-flight actions automatically.

## Typed tools and confirmation

| Tool | Arguments | Server guarantees |
| --- | --- | --- |
| `lookup_equipment` | `asset_id` or `name` | Bounded strings, real synthetic records only; one matching record verifies an asset for this session |
| `list_existing_tickets` | `asset_id` | Requires a previously verified asset |
| `draft_ticket` | `asset_id`, `issue`, `reported_urgency` | Verified asset, issue 8 to 600 characters, urgency enum, existing-ticket check |
| `create_ticket` | `draft_id`, `confirmation: true` | Active session draft, presentation flag, independent explicit confirmation grant |

Unknown fields are rejected by Pydantic. The LLM cannot grant itself confirmation by passing `confirmation: true`. Only the UI's `confirm` event or an exact final utterance can grant it. Accepted phrases are “confirm ticket”, “confirm the ticket”, “yes confirm ticket”, and “yes create the ticket”, with optional trailing punctuation. A bare “yes” is deliberately insufficient. Negative or quoted longer requests do not match the full-utterance confirmation pattern. Recognition errors remain a live speech risk; use the UI button when certainty matters.

Creation uses `BEGIN IMMEDIATE`, a unique draft ID, a normalized issue fingerprint, and an asset-level duplicate check inside the transaction. A retry returns the existing record. A new draft revokes the prior confirmation capability. Tickets and tool outcomes are persisted. A disconnect during an already committed confirmed action cannot roll it back; reconnect and inspect history rather than blindly repeating the action.

## Operations workspace

The fixed sidebar provides Voice playground, Session history, Analytics, Usage & metrics, and Permissions. Only the right content pane scrolls. Analytics follows the supplied compact two-column reference: tool activity, observed state time, tokens per turn, first-audio latency, ticket progress and server policy. Open controls lead to the corresponding records or reveal pipeline timing details. Animations use native CSS and requestAnimationFrame, respect reduced motion, and never manufacture activity. Analytics refreshes every 10 seconds while visible; Usage and Permissions refresh every 15 seconds.

Usage has 7/30/90-day UTC filters, cumulative token measurements, model/channel drill-down, daily group bars, recent turns and JSON export. A unique per-turn ID makes ledger insertion idempotent. Interrupted and failed turns are recorded independently of completed-turn analytics. Missing provider reports remain unknown; partial reports preserve available counts and set `usage_complete=false`. Aggregated `unreported_turns` includes partial reports. A turn with no LLM call records actual zero tokens. Historical events are not backfilled. The coverage start is visible in the interface.

Audio input units measure completed utterances submitted to STT, including silence and pre-roll. Output units measure generated PCM duration, not audible playback. Inference durations measure awaited operation time, including time before cancellation, not CPU utilization. State intervals are recorded when a state changes or a session closes; an in-progress interval appears after that boundary. The ledger contains provider, model, source, outcome and units for future pricing integration. No billing, prices, currency conversion, quotas or fabricated spend are implemented.

Permissions supports Read only, Confirm writes and Blocked presets, plus individual tool controls. Changes persist in SQLite with before/after audit records and are enforced before tool execution. Ticket creation checks its enabled rule again inside the transaction. Explicit confirmation of the active, presented draft remains mandatory in every policy. Disabling a tool does not cancel a previously completed action or promise to stop an already running read. The HTTP API rejects unknown tools, non-boolean values and attempts to modify the confirmation requirement.

Engine architecture provides a layered dependency board with compact module chips, colored connections, search and stage filters. Stage details open in a modal. Other tabs expose a branching state-machine investigation, a searchable audio-contract reference and a delivery roadmap with dependency phases and acceptance criteria. Audio contract groups packet fields, conversation events, playback controls and safety limits, with wire notation, validation rules, implementation sources and a selectable packet anatomy. The State machine view includes selectable transition steps, actual completed state-duration strips and a state inspector. Its horizontal visual flow can be paused, stops offscreen and respects reduced motion; it never changes the engine state or invents telemetry. Roadmap bars do not claim calendar dates or completion percentages. The board shows observed readiness and structural connections without simulating traffic. Long data panels scroll internally; the sidebar stays fixed. Custom dropdowns support keyboard navigation and render outside clipped cards. Data loading recovers an expired local cookie once and reports route, Origin, server and network failures separately. An older running backend must be restarted once to pick up the development reload setting.

Session history includes a selectable, ordered execution trace with technician, engine, tools and response lanes. Inspect recorded payloads and timing fields, or export the trace. A response-prepared event does not prove the user heard the speech.

## API and local safety boundary

All `/api/*` endpoints except bootstrap require an HttpOnly, SameSite=Strict process-local cookie. `POST /api/bootstrap` requires a loopback peer and the exact configured UI Origin. WebSocket admission checks peer, Origin, cookie, and the active-session limit. Host validation accepts local hostnames. There is no public inference endpoint or provider-key endpoint.

| Endpoint | Response |
| --- | --- |
| `POST /api/bootstrap` | Local session cookie; requires Origin `http://localhost:3000` |
| `GET /api/health` | Model/provider readiness, configured model, VAD silence, active count |
| `GET /api/assets` | Synthetic equipment records |
| `GET /api/sessions` | Most recent 50 sessions |
| `GET /api/sessions/{id}` | Session and up to 1,000 persisted ordered events |
| `GET /api/analytics` | Real counts, turn timings, reported token usage and tool outcomes |
| `GET /api/usage?days=30` | 1 to 90 UTC days of reported usage, model/channel totals, daily series and latest 80 ledger records |
| `GET /api/permissions` | Persistent tool rules, fixed confirmation requirement and latest 20 policy changes |
| `PATCH /api/permissions` | Strict `{ "rules": { "draft_ticket": false } }` update; private cookie and exact UI Origin required |
| `WS /ws` | Audio/control contract above |

Default limits: two active inference sessions, 32 queued inbound messages per session, 64 KiB WebSocket transport messages, exact-size audio frames, 4 KiB control JSON, 100 controls per second, and sustained audio capped at 40 frames/second with a 64-frame burst allowance. The browser terminates if buffered outgoing audio exceeds 32 KiB. Input queue overflow closes the session rather than silently dropping samples. Socket reads time out after 30 seconds without input.

Loopback bootstrap is a laptop trust boundary, not internet authentication. Do not expose either development server through a tunnel or public reverse proxy. A network deployment would require a separate authenticated origin, TLS, authorization, and resource quotas. Transcript text and tool data persist locally in SQLite and are sent to the selected LLM; raw microphone audio is never written by the application. Generated synthetic evaluation WAVs are the only intentional audio files.

## Check local readiness

```bash
PYTHONPATH=backend .venv/bin/python scripts/doctor.py --check-provider
```

The doctor reports whether the selected key, model files and dependencies are present, then optionally sends one synthetic live tool-decision request. It never prints the key. A connection failure does not prove the key is invalid. Changing provider requires restarting the backend. The current local configuration selects Groq; `.env.example` remains a template.

## Evaluation and checks

```bash
./scripts/check.sh
PYTHONPATH=backend .venv/bin/python scripts/generate_fixtures.py
PYTHONPATH=backend .venv/bin/python scripts/evaluate.py
```

`fixtures/manifest.json` labels complete issues, missing information, interruption corrections, explicit confirmation, negated confirmation, and silence. The fixture generator uses local Piper speech plus controlled leading/trailing silence. No real-person recording is committed. The application never serves these files as responses.

Evaluation reports normalized word edit distance divided by reference word count, scripted tool task completion, and p50/p95 timings from observed browser events. WER on generated Piper speech is not human microphone WER. The tool-completion score exercises scripted decisions against real SQLite and is not a live LLM task-success benchmark. A missing model or empty measurement set yields `null`, never a fabricated number. `--skip-stt` permits business-workflow evaluation without weights.

First-audio latency is measured from the server-observed end of speech (VAD boundary minus rounded silence) through the browser's playback-start acknowledgment. It includes acknowledgment transit and scheduling error. Stop latency starts when server VAD triggers interruption and ends at the browser clear acknowledgment, only when audio was scheduled. It does not include user-speech onset detection delay or measure sound leaving a speaker. Inference stages are cumulative worker/provider durations, not additive components of first-audio latency. Interrupted turns do not contribute completed-turn latency samples. The Usage ledger separately captures interrupted and failed turns, preserving available token reports and flagging incomplete usage. Analytics discloses its 10,000-event window.

Live acceptance still required: microphone permission, actual capture-rate handling, warm Whisper/Silero/Piper, an authorized provider, missing-detail dialogue, audible sequential playback, headphone barge-in, stale-chunk rejection, confirmed ticket creation, and reconnect. Record hardware, model revisions, provider/model, browser, sample rates, case outcomes and actual timing samples. See [the live check procedure](docs/live-check.md).

## Dependencies and licenses

See [third-party notices and model provenance](docs/licenses.md) before distributing a packaged application or model files. Faster Whisper and upstream Whisper weights are MIT; Silero is MIT. Piper 1.3.0 is GPL-3.0-or-later and bundles espeak-ng. Voice dataset terms are separate from the engine license. The chosen LJSpeech voice model card identifies a public-domain dataset; do not assume another voice shares those terms. Model downloads save their cards and SHA-256 provenance manifest.

Provider compatibility follows the [Gemini OpenAI-compatible API](https://ai.google.dev/gemini-api/docs/openai) and [Groq compatibility documentation](https://console.groq.com/docs/openai). Actual provider interoperability remains unverified until a key is configured.
