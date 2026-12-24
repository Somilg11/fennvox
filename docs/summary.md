# fennvox: engineering interview reference

## Project statement

fennvox is a browser-to-Python conversational voice engine with a synthetic warehouse maintenance workflow. It owns the microphone framing, resampling, WebSocket transport, VAD endpointing, inference scheduling, conversation state, tool validation, playback ordering and interruption behavior. It reuses pretrained Whisper, Silero and Piper models, and external LLM inference through interchangeable providers.

The business outcome is narrow: identify equipment, gather the technician's issue and reported urgency, draft a ticket, obtain explicit confirmation, and commit one durable result. The product is not a general assistant, telephony system, or SaaS platform.

Present verification honestly. Automated tests exercise actual transport handlers, argument guards and SQLite transactions with mocked speech/provider components. No real browser microphone, Piper playback, live-provider task completion or latency benchmark was established in the implementation environment. See verification records before quoting a result.

## A useful two-minute explanation

“The browser captures microphone samples in an AudioWorklet and continuously converts the actual device rate into 16 kHz mono PCM16. It sends numbered 512-sample frames over a local WebSocket. Python feeds those frames through a per-session Silero VAD state and sample-counted endpoint detector. After enough silence, a dedicated worker transcribes the bounded utterance with Faster Whisper.

“A separate async response task streams a typed decision from Gemini, Groq or OpenAI. Pydantic validates its arguments. The application runs real warehouse lookup and ticket tools against SQLite. Verified results become short sentences for Piper, then rate-tagged PCM chunks for ordered browser playback.

“Input stays live throughout. New speech increments a response epoch, cancels the old async task, clears scheduled browser sources and invalidates late output. A native inference call may keep running in its fixed worker, but it cannot emit stale audio. Ticket creation also requires an independent confirmation capability. The model cannot grant that capability by writing true in an argument.”

Do not describe synthetic fixtures as recorded technician conversations. Do not claim this project trained a model or built perfect acoustic echo cancellation.

## File map

| File or directory | Responsibility |
| --- | --- |
| `backend/fennvox/app.py` | Lifespan, loopback authorization, HTTP contracts, bounded WebSocket receive/consume tasks |
| `backend/fennvox/config.py` | Validated environment settings and server-only key selection |
| `backend/fennvox/audio.py` | PCM header parser, sequence enforcement, polyphase resampling and endpoint detector |
| `backend/fennvox/models.py` | Warm model lifecycle, ONNX VAD session state and fixed inference executors |
| `backend/fennvox/provider.py` | Streaming OpenAI-compatible adapter, fragmented tool assembly and usage collection |
| `backend/fennvox/engine.py` | Per-session state, response epochs, turn task, TTS chunking, playback acknowledgments and metrics |
| `backend/fennvox/tools.py` | Pydantic tool contracts, verified-asset set, confirmation capability and canonical speech |
| `backend/fennvox/store.py` | Synthetic seed data, persistence and atomic ticket transaction |
| `frontend/public/pcm-worklet.js` | Continuous causal FIR resampling and PCM framing |
| `frontend/lib/use-voice.ts` | Permission, audio graph, socket lifecycle, ordered playback and barge-in clearing |
| `frontend/lib/ordering.mjs` | Epoch comparison and binary packet encoder shared with deterministic tests |
| `frontend/components/waveform.tsx` | AnalyserNode frequency display, with an idle baseline instead of fake speech |
| `frontend/app/playground/page.tsx` | Playground, ticket review, tool activity, asset cards, history and analytics |
| `backend/tests` | Numeric, state, tool, provider-adapter and in-process WebSocket checks |
| `frontend/tests` | Actual worklet execution in a sandbox, PCM layout and epoch rejection |
| `fixtures/manifest.json` | Synthetic utterance labels and expected equipment |
| `scripts` | Local setup, development supervisor, model download, fixture generation and evaluation |

## Audio math and transport choices

At 16,000 samples per second, 512 samples represent 32 ms. Each signed 16-bit sample uses two bytes, so one frame contains 1,024 PCM bytes. The header is 12 bytes: four-byte magic, uint32 sequence, uint32 sample rate, all little endian. The complete message is exactly 1,036 bytes. Nominal payload bandwidth is roughly 32 KB/s plus headers and WebSocket overhead.

The capture device cannot be assumed to run at the requested rate. AudioContext often uses the device's 44.1 or 48 kHz rate. Encoding those samples as though they were 16 kHz would distort both timing and pitch. The worklet explicitly converts the input stream with a windowed-sinc FIR and persistent fractional phase. The filter uses previous samples with a fixed delay, so it does not require future render quanta or an unbounded buffer.

Resampling is not merely selecting every third sample. A low-pass filter suppresses frequencies above the destination Nyquist frequency before rate reduction. Fractional conversion at 44.1 kHz also requires phase continuity across block boundaries. Tests run the actual worklet source at 16, 44.1 and 48 kHz and check frame count and retained tone energy. Offline fixture conversion uses SciPy polyphase filtering and tests alias rejection.

The browser averages channels to mono and clamps floats before PCM16 conversion. Server frames are rejected if the rate, magic, byte size or next sequence is wrong. Sequence gaps are not silently interpolated because a discontinuity would make endpointing and transcription harder to reason about.

A WebSocket is sufficient for this laptop application: ordered reliable delivery, one transport for metadata and audio, and no peer-to-peer networking requirement. It also introduces head-of-line blocking and requires explicit backpressure. This would need reassessment for lossy mobile networks, remote media paths or many concurrent callers.

## Endpoint detector

Silero's ONNX inference session is shared, but its recurrent tensor and 64-sample context are per conversation. Sharing a mutable recurrent state across sockets would mix speakers and create nondeterministic segmentation. The wrapper supplies the state with each 512-sample inference and stores the returned state only in that session.

A start probability of at least 0.6 begins an utterance. A continuation threshold of 0.4 reduces rapid boundary oscillation. The endpoint retains a bounded pre-roll deque so an initial consonant is not lost while VAD becomes confident. It counts quiet frames rather than sleeping for a silence timeout. This makes decisions deterministic for an input sequence and independent of event-loop scheduling jitter.

At least three voiced frames are needed for a completed utterance. This suppresses very short noise transcripts, but a single confident frame still stops playback immediately. That is a deliberate latency-versus-false-interruption tradeoff. The endpoint ends after configured silence or the maximum frame count. A maximum duration prevents a stuck microphone or continuous background noise from producing an unlimited transcription allocation.

The 640 ms default silence adds noticeable turn latency. Lower values make the agent feel faster but split pauses inside a technician's sentence. Higher values preserve phrasing but make turn-taking sluggish. There is no universally optimal value; the live check should measure premature cutoffs alongside first-audio percentiles.

## Async orchestration and cancellation

There are distinct responsibilities:

1. Receive and validate WebSocket messages.
2. Consume a bounded input queue and run VAD.
3. Execute a cancellable response task for the latest completed utterance.
4. Run native inference on fixed executors.
5. Schedule audio on the browser's AudioContext clock.

Playback acknowledgments bypass the input queue so they can release response backpressure even when audio frames are waiting. The response task never owns the microphone receive loop.

`async def` alone does not make CPU inference nonblocking. Calling Whisper, Piper or an ONNX model directly on the event loop would delay microphone reception and interruption handling. The model wrapper submits work to dedicated single-worker pools. Loading and warm-up also run outside the event loop.

Cancellation has two layers. Cancelling an asyncio task stops its orchestration and propagates into the provider request. It does not forcibly terminate a CTranslate2/ONNX call already running in a thread. A monotonically increasing response ID closes that gap: after inference returns, the response task must still own the current epoch before publishing audio. The browser independently refuses stale epochs.

A barge-in sequence is: detect speech, increment epoch, cancel the prior response, signal pending acknowledgments, clear the pending map, emit interruption/clear, return the state to listening and keep collecting speech. The browser stops every scheduled AudioBufferSource, detaches its completion handler, cancels first-playback timers, and resets its scheduling cursor.

There are no background per-token inference threads. Fixed worker count and cancellable queued futures bound concurrency. A slow native job can still delay a later job, which is an honest limitation of this small CPU implementation. Process-isolated workers with hard kill budgets would offer stronger recovery at higher complexity and memory cost.

## Playback ordering and buffering

Piper receives sentence-sized text and returns PCM with its actual voice rate. The browser creates an AudioBuffer at that rate; Web Audio converts to the hardware output rate. It schedules the next source after the previous source's end time rather than playing each incoming message immediately.

The server emits at most 32,000 PCM bytes per chunk and permits only four unacknowledged chunks. This bounds browser scheduled audio and server output pressure. It does not wait for each chunk to finish before preparing the next one, so ordered playback can remain smooth. A 15-second acknowledgment timeout prevents a disconnected or suspended player from holding the response indefinitely.

Base64 JSON output is intentionally easy to inspect but adds about one-third wire overhead and allocates copies. Binary output frames with a response/chunk header would be a sensible later optimization. Input already uses binary frames because it is continuous and latency-sensitive.

## Business grounding and LLM boundary

The LLM is responsible for interpreting the technician's request and choosing the next typed operation. It is not the authority for equipment facts or whether a side effect succeeded. Tool parameters are bounded Pydantic models with unknown fields forbidden. Drafting requires a verified asset ID, a sufficiently descriptive issue and a reported urgency enum.

Free-form LLM text can sound fluent while inventing an asset location or claiming a ticket was created before an API call. This MVP removes that failure mode from spoken factual responses: it uses finite clarification speech acts and canonical sentences populated from successful tool results. Provider tool fragments are streamed and bounded, then validated before use.

This is a conscious constraint on the original free-form sentence-streaming idea. It buffers one typed decision before speech and does not forward arbitrary LLM prose into TTS. It is less expressive, adds a validation boundary to first audio, and can sound repetitive. The benefit is a small, inspectable path from an equipment row or committed ticket to a spoken claim. A future system could allow richer language with claim-level grounding checks and explicit restrictions around side effects.

The system prompt is only behavioral guidance. It is not a security boundary. The technician must review the extracted issue and urgency. The model can still ask the wrong question, choose a poor lookup query, fail to normalize a spoken asset number, or misextract urgency. Those are live evaluation targets, not things unit tests prove away.

## Confirmation capability

`confirmation: true` is necessary but insufficient. A model can generate that literal, so trusting it alone would make “explicit confirmation” cosmetic.

The server stores an active draft ID per session and marks the draft presented after sending it to the client. A UI confirmation message names that active ID. Alternatively, an exact recognized final utterance matches a small phrase set. Only those user-originated paths set the independent server-side confirmation capability. A replacement draft clears it.

Creation then checks the current session, active draft, presented flag, grant and true literal. A caller cannot confirm another session's draft or create an arbitrary unpresented draft. A bare “yes” is intentionally not sufficient because its referent can be ambiguous. Whole-utterance matching rejects a negated sentence containing the same words.

Speech recognition can still misrecognize a negative utterance as positive. No text parser can recover information lost by STT. The on-screen review/button is the more explicit confirmation channel. The live test must include negation and corrections.

## Idempotency and duplicates

Draft ID uniqueness handles retries of the same operation. A normalized issue fingerprint helps exact-equivalent reports. The MVP also permits only one open ticket per asset, because semantic paraphrase matching would otherwise require a separate similarity policy.

The check and insert occur inside `BEGIN IMMEDIATE`. SQLite serializes competing writers before they inspect the ticket table. The second transaction observes the first committed record and returns it. A check followed by an unlocked insert would permit two sessions to race and create duplicates. Tests cover concurrent sessions with differently phrased issues.

The restrictive one-open-ticket policy is intentional scope. It can reject a second legitimate fault for the same asset. Supporting independent concurrent faults would require ticket status, duplicate categories, escalation policy and a better business definition of a duplicate. Do not claim that hashing solves semantic deduplication generally.

If a confirmed create commits and a socket drops before the result arrives, the ticket still exists. Exactly-once network delivery is not promised. The durable record and idempotent retry provide a practical outcome despite at-least-once user retries.

## Persistence and isolation

SQLite stores assets, sessions, ordered events, drafts and tickets. Model context, VAD state, response task, epoch, active draft and confirmation grant are scoped to the live session. The server trims complete conversation groups so a retained tool result is not orphaned from its assistant tool call.

Reconnection deliberately starts a fresh live context. History stays readable, but old audio, sequence numbers and confirmation grants are not resumed. This avoids replaying an action from an uncertain partially completed turn. It means a technician may need to repeat details after a connection failure.

Raw microphone audio is never written. Transcripts and tool data do persist locally and are included in provider context. That distinction should be clear in a demo. Generated synthetic WAVs are stored only for reproducible testing.

## Security boundary and resource limits

The default is a local-only laptop service. A loopback peer and exact browser Origin bootstrap an HttpOnly SameSite cookie. WebSocket admission checks the same Origin and cookie plus the active session count. Cross-origin pages cannot bootstrap this credential through the permitted browser flow. Trusted-host checks reduce DNS-rebinding exposure.

This is not authentication for a public deployment. A local process has laptop access. Do not expose the API through a public tunnel or assume CORS protects server-to-server callers. An internet service would need account authentication, authorization, TLS, rate limiting, observability and stronger resource isolation.

The system bounds frame size, control size/rate, audio rate, input queue, output window, utterance duration, conversation history, tool steps, provider tokens, call duration and inference worker count. On overload it closes the socket rather than silently dropping audio and corrupting sequence semantics. Errors expose a safe message and exception class, not provider payloads or credentials.

## Measurement interpretation

WER uses normalized word tokens and Levenshtein distance. It counts substitutions, deletions and insertions, divided by reference words across the corpus. Silence contributes insertion errors but no reference words. WER can exceed one when there are many insertions. Empty or missing data does not become zero WER.

The fixture set covers normal speech, missing information, corrections, confirmation, negation and silence. Piper-generated speech is reproducible but easy compared with real technicians, noise, accents and asset identifiers. It cannot justify a human-microphone accuracy claim.

The task evaluator exercises real tools and SQLite with scripted decisions. Its passing checks mean the deterministic business boundary behaved correctly. They do not measure whether a live LLM asks the right question or extracts the correct issue. A true task-completion study requires labeled conversations and manual or explicit reference outcome checks.

First-audio latency is anchored to the server-observed speech endpoint and ends at a browser scheduled-playback acknowledgment. This avoids pretending server audio generation time equals audible response time, but includes acknowledgment transit and browser timer error. It is not acoustic ground truth. The configured silence is included by subtracting the rounded silence from the boundary timestamp.

Stop latency is server VAD interruption to browser clear acknowledgment. It excludes speech onset to VAD detection. Audio hardware buffers can still contain a short tail after a source is stopped. Both facts matter when someone asks whether barge-in is “instant.”

Stage durations sum worker/provider time across a turn. They are not an additive decomposition of first-audio latency because later sentences and decisions occur after first playback, and playback overlaps synthesis. Completed-turn analytics excludes interrupted turns. The separate usage ledger records interrupted and failed turns, preserves available token reports and marks incomplete usage explicitly. Missing provider usage is not estimated as a benchmark.

## Test strategy and evidence

Deterministic tests target invariants that do not require a paid provider or human microphone: exact VAD boundaries and pre-roll, duration caps, resampling tone/alias behavior, byte layout, replay rejection, isolated recurrent state, history-group trimming, bounded playback window, stale-epoch rejection, task cancellation, provider failure recovery, argument validation, confirmation and atomic duplicates.

Provider tests pass fragmented SSE tool arguments through the real async client using an HTTP mock transport. They run the same adapter for Gemini, Groq and optional OpenAI. This verifies serialization/parsing behavior against the supplied fixture protocol, not live service interoperability.

The in-process WebSocket integration feeds numbered PCM through the actual route and session engine, uses mocked speech/provider models, runs actual typed tools/SQLite, drains audio acknowledgments, confirms a draft, and inspects the persisted outcome. Label the mocked parts when describing this test.

Frontend tests execute the worklet source in a JavaScript VM at several input rates rather than testing a duplicate resampler. Epoch and packet tests verify shared transport functions. Actual microphone hardware, AudioContext scheduling, source stopping and browser permission still require the manual live check.

Automated verification covers deterministic engine behavior, static checks and the production frontend build. Real microphone, model and provider acceptance remains separate. See `docs/verification.md` for the observed results and remaining limits.

## Likely interview questions

**Why not call a voice platform?** The learning objective is owning the latency and cancellation boundaries. A managed service would hide the core engineering work. This small local scope makes those boundaries reviewable.

**Why use Python if audio is real time?** Browser capture and playback have their own audio clock. Python orchestrates framed speech and model calls rather than participating in a hard real-time audio callback. Native inference runs on workers. The design is turn-based speech with responsive interruption, not continuous streaming ASR.

**What does asyncio cancellation guarantee?** It cancels cooperative async work and queued futures. It does not kill native code already running. Epoch validation supplies output safety after cancellation.

**Can the LLM create a ticket without permission?** It can request the tool, but the server rejects creation without the active presented draft and independent user confirmation grant.

**What if two users confirm duplicates?** The database write lock serializes the asset-level duplicate check and insert. Both callers get one durable ticket ID. Separate-session grants are still required.

**Why no partial transcripts?** A final-utterance pipeline keeps provisional text from being mistaken for confirmed instructions. It costs turn latency. Streaming ASR would require revision semantics and a policy prohibiting side effects on provisional text.

**What would you optimize first?** Measure on the target laptop. Likely candidates are silence tuning, fewer LLM decision round trips, smaller Whisper variants, first-sentence synthesis and output framing. Do not optimize the transport before measuring model time and endpoint delay.

**What is still unproven?** Live provider compatibility, natural missing-detail dialogue, Piper runtime behavior on a fresh installation, microphone WER, audible ordering, headphone interruption timing and full confirmed-ticket acceptance.

## Sensible next steps

Complete the live acceptance procedure first and preserve actual results. Then improve asset-name normalization, cancelled-turn telemetry, stronger token/character history budgeting, voice-specific sentence segmentation, browser playback tests and accessible focus management. Consider a binary output protocol only after measuring overhead. Introduce process isolation if native inference hangs are observed. Keep billing, public deployment, telephony and multi-tenant product features outside this MVP.

## Current interface

The public homepage reuses the voice orb and four Architecture views. Its engine previews are interactive; separate Analytics, Usage, Session history, Tool activity and Permissions previews use clearly labeled illustrative fixtures. The workspace continues to use actual private API records. Landing fixtures never write to the ledger or policy.

The fixed-sidebar application exposes history, metering, permissions and architecture alongside the live voice workflow. Shared components use compact borderless surfaces, custom dropdowns and bounded scrolling. Dialog dismissal retains the modal through its exit animation, and reduced motion bypasses decorative animation. Footer brand marks use external pinned SVG assets; the application's supplied logo stays local.

See `docs/verification.md` for current automated results and `docs/live-check.md` for remaining real-device acceptance.
