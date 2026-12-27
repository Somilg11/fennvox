# Development handoff

Fennvox is a voice helpdesk for factory and warehouse workers: a FastAPI voice engine and a Next.js frontend. Start with the setup and run instructions in [README.md](../README.md).

## Runtime boundaries

- The browser captures microphone audio, resamples to mono PCM16 at 16 kHz and sends sequenced FVX1 packets over a private WebSocket.
- Silero VAD, Faster Whisper and Piper run locally. A configured Gemini, Groq or OpenAI-compatible provider handles transcript-based decisions.
- Response epochs reject stale output after interruption. Native work that has already started may finish, but its invalidated output is discarded.
- Equipment lookups and ticket operations use SQLite. Creation requires explicit confirmation of the active draft; company rules cannot bypass that requirement.
- API keys remain server-side. Raw microphone audio is not persisted by default.

## Companies and access

- `Store` holds what is shared: schema, accounts, call events and usage. `Company` extends it and adds the company ID to every query. Calls and admin requests only ever receive a `Company`.
- `/report/<company>` and `/board/<company>` are public. The call page sends the caller's name and phone as the first WebSocket message, never in the address.
- A public address is `call_link` or `board_link`, not the company ID, so an admin can replace either one. The cookie names the current password, so changing it ends other sign-ins.
- Machine notes live in `machines.details` as JSON. The `answer_from_notes` step is the only place where model wording reaches a caller in the maintenance flow, and it receives only `usable()` notes: unchecked guides never leave the database. It cannot write a ticket.
- `limits.py` holds the call limits and `showcase.py` the sample factory of demo mode. The viewer role is refused every change in one place, `admin()` in `app.py`.
- `FENNVOX_DEVELOPER_MODE` guards the developer routes in `app.py` and, through `next.config.mjs`, the matching views.
- The frontend forwards `/ws` and `/api` to port 8000, so every request reaches the backend from this computer. Only the signed cookie identifies an admin.
- Older databases are upgraded at startup. Rows without a company are adopted by the first company created. The unused tables from earlier versions are left in place.

## Interface

The homepage explains the product with example data. The admin page has five views: Ticket board, Calls, Machines, Permissions and Settings. Developer mode adds Overview, Voice playground, Analytics, Usage and Engine architecture.

Shared controls use compact borderless surfaces. Focus uses surface contrast and link underlining. Dialogs preserve the native modal focus trap through their entry and exit animations. Decorative animation respects reduced motion and visibility where supported.

## Main implementation files

| Area | Files |
| --- | --- |
| Voice engine | `backend/fennvox/engine.py`, `audio.py`, `models.py`, `provider.py` |
| Accounts, companies and tools | `backend/fennvox/access.py`, `store.py`, `company.py`, `tools.py`, `policy.py` |
| Browser capture and playback | `frontend/lib/use-voice.ts`, `frontend/public/pcm-worklet.js` |
| Call page and board | `frontend/components/worker-call.tsx`, `ticket-board.tsx`, `frontend/lib/call-text.ts` |
| Admin | `frontend/components/admin-dashboard.tsx`, `workspace.tsx`, `machine-list.tsx`, `machine-sheet.tsx`, `machine-import.tsx`, `company-settings.tsx`, `session-history.tsx`, `permissions-dashboard.tsx` |
| Machine notes and list files | `backend/fennvox/machine_details.py`, `frontend/components/machine-sheet.tsx`, `frontend/lib/machine-file.mjs` |
| Developer views | `backend/fennvox/insights.py`, `frontend/components/analytics-dashboard.tsx`, `engine-architecture.tsx` |
| Homepage | `frontend/components/landing-*.tsx` |

Footer stack marks load pinned Devicon SVGs through jsDelivr. They require browser network access. The supplied fennvox logo is local.

## Verification

See [verification.md](verification.md) for automated results and [live-check.md](live-check.md) for the remaining microphone, model, provider and playback acceptance procedure. Deterministic tests do not establish live speech accuracy or latency.
