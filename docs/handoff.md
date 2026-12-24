# Development handoff

fennvox is a local FastAPI voice engine and Next.js maintenance workspace. Start with the setup and run instructions in [README.md](../README.md).

## Runtime boundaries

- The browser captures microphone audio, resamples to mono PCM16 at 16 kHz and sends sequenced FVX1 packets over a private WebSocket.
- Silero VAD, Faster Whisper and Piper run locally. A configured Gemini, Groq or OpenAI-compatible provider handles transcript-based decisions.
- Response epochs reject stale output after interruption. Native work that has already started may finish, but its invalidated output is discarded.
- Equipment lookups and ticket operations use SQLite. Creation requires explicit confirmation of the active draft; policy presets cannot bypass that requirement.
- API keys remain server-side. Raw microphone audio is not persisted by default.

## Interface

The public homepage contains the automatic four-state orb, interactive engine previews, five passive sample-data previews and expandable capability panels. Landing samples are illustrative fixtures and are never written to the database. Real microphone capture starts only after an explicit action and readiness checks.

The application at `/playground` contains voice capture, history, Analytics, Usage, Permissions and four Architecture tabs. Workspace data comes from the private API. The sidebar stays fixed while right-side content and bounded detail regions scroll.

Shared controls use compact borderless surfaces. Focus uses surface contrast and link underlining. Dialogs preserve the native modal focus trap through their entry and exit animations. Decorative animation respects reduced motion and visibility where supported.

## Main implementation files

| Area | Files |
| --- | --- |
| Voice engine | `backend/fennvox/engine.py`, `audio.py`, `models.py`, `provider.py` |
| Persistence and tools | `backend/fennvox/store.py`, `tools.py`, `policy.py`, `metering.py` |
| Browser capture and playback | `frontend/lib/use-voice.ts`, `frontend/public/pcm-worklet.js` |
| Public page | `frontend/components/landing-experience.tsx`, `landing-showcase.tsx`, `landing-records.tsx` |
| Sample data | `frontend/lib/landing-sample-data.ts` |
| Architecture | `frontend/components/architecture-graph.tsx`, `state-investigation.tsx`, `audio-contract.tsx`, `architecture-roadmap.tsx` |
| Shared styling | `frontend/app/density.css`, `landing.css`, `dashboard.css`, `operations.css` |

Footer stack marks load pinned Devicon SVGs through jsDelivr. They require browser network access. The supplied fennvox logo is local.

## Verification

See [verification.md](verification.md) for automated results and [live-check.md](live-check.md) for the remaining microphone, model, provider and playback acceptance procedure. Deterministic tests do not establish live speech accuracy or latency.
