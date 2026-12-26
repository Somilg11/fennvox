# Sarvam Year-End Hackathon: fennvox

## Entry and provenance

Proposed track: **Open Initiative**. fennvox applies multilingual voice to synthetic field-service reports, grounded equipment lookup and explicitly confirmed maintenance tickets.

Baseline **`c12f6e4`**, authored **December 24, 2026 at 19:43:51 +05:30**, predates the kickoff. It already contains the local voice engine, confirmation guards, SQLite workflow and UI. The hackathon work extends that application with Sarvam STT, LLM and TTS integration, language-aware operation and provider tests. Do not describe the whole baseline as newly built during the event, backdate commits or manufacture a build streak.

The public FAQ does not explicitly settle reuse of a pre-kickoff baseline. **Organizer confirmation on Discord remains pending.** Keep the baseline and subsequent commits visible when asking.

## Official requirements and schedule

- The event runs from **December 25, 2026, 00:00 IST** until **December 30, 2026, 00:00 IST**. December 29 is the last full build day.
- Use at least one Sarvam product. Intended implementation: Saaras STT, Sarvam LLM and Bulbul TTS.
- Public code and meaningful daily commits are used to review progress. Indian-language support, a live link, video and README are also recognized.
- The leaderboard update form is **not the final submission form**. Follow final instructions shared by the organizers on Discord.
- Progress posts require their own submission through the event's update flow. Do not claim points or approval before review.

Sources: [official event](https://www.sarvam.ai/year-end-hackathon), [official FAQ](https://www.sarvam.ai/year-end-hackathon/faq). Registration is already handled by the participant; this document does not attest organizer approval or prior-code eligibility.

## Submission checklist

- [ ] Confirm baseline reuse and any additional rules in Discord; record the organizer response.
- [ ] Add `SARVAM_API_KEY` to local `.env` only and verify account access to the configured models.
- [ ] Run automated tests and record the exact commands and results.
- [ ] Verify real English, Hindi and Hinglish calls separately. Record tested languages rather than assuming all provider languages work.
- [ ] Verify unknown asset, missing urgency, negative confirmation, correction/barge-in, provider errors and duplicate-ticket prevention.
- [ ] Record real stage timings and usage coverage. Do not present landing samples as measured results.
- [ ] Review secrets, fixtures, license notices and private data before any publication.
- [ ] Make the repository public only after explicit owner approval.
- [ ] Commit meaningful new work on actual build days; do not rewrite dates to gain points.
- [ ] Prepare a reachable demo or documented local demonstration. Public hosting requires a WebSocket backend and reviewed public-access controls.
- [ ] Record and upload a short demo video after live verification, then add its actual URL to README.
- [ ] Submit the final entry using the organizers' announced instructions, not just the leaderboard form.
- [ ] Submit any approved progress post/update manually with the registered identity.

## Demo script, approximately three minutes

1. **Problem and honesty:** explain that technicians can report in Hindi/English/Hinglish, and show the Dec 24 baseline plus the new Sarvam changes.
2. **Credential boundary:** show only readiness and selected products/models, never `.env` or a key.
3. **Live report:** choose a language and speak a synthetic fault with asset and urgency. Show Saaras transcript, grounded lookup and existing-ticket result.
4. **Interruption:** correct the asset or issue during a response. Show cancelled output and the revised draft.
5. **Safety:** reject a confirmation, then explicitly approve the correct displayed draft. Show the returned ticket ID and one durable record.
6. **Evidence:** inspect actual STT/LLM/TTS timing, trace and usage. Distinguish real observations from labeled landing samples.
7. **Limits:** state tested languages, unresolved API/audio issues and any hosting limitation honestly.

Example report: “Conveyor 04 se grinding noise aa rahi hai. Urgency high hai.” Hindi example: “कन्वेयर 04 से घिसने की आवाज़ आ रही है। इसकी प्राथमिकता उच्च है।” See `fixtures/multilingual.json` for negative and missing-detail cases.

## Progress post draft, not published

> Building fennvox for #SarvamYearEndHackathon: a multilingual maintenance-reporting workflow using Sarvam speech and language APIs. The existing application grounds equipment facts in SQLite and requires confirmation before creating a ticket. New work adds Sarvam integration and Hindi/English/Hinglish coverage. Hindi TTS, synthetic-audio Hindi STT and a streaming typed tool decision have passed bounded live API smoke checks. Browser microphone acceptance and a demo recording are next. The README identifies the pre-event baseline and what is new. @SarvamAI @SarvamForDevs

Replace the final status with verified results and add actual public repository/demo links before posting. This draft does not claim full browser voice acceptance or publication.


## Current verification evidence

- Backend: 54 tests pass, including mocked Sarvam REST contracts, fragmented LLM tool calls, malformed audio, rate limits and Hindi/Hinglish confirmation boundaries. Ruff lint and formatting pass.
- Frontend: 18 tests, ESLint, strict TypeScript and the production build pass.
- Real Sarvam smoke checks subsequently passed outside the network sandbox: Hindi `bulbul:v3`/`shubh` TTS produced 69,632 PCM bytes at 24 kHz in 0.63 s; that synthetic audio downsampled to 16 kHz returned “कन्वेयर 4 में खराबी है।” through `saaras:v4` Hindi STT in 0.25 s; a code-mixed Conveyor `CV-04` grinding/high-urgency report returned the typed `lookup_equipment` call through streaming `sarvam-105b` in 0.71 s. These are single-request observations, not benchmarks. The earlier sandbox `ConnectError` is historical and was resolved by this external verification.
- The browser successfully loaded `localhost:3000/playground` with Engine online, Sarvam, `sarvam-105b`, configured credentials/speech readiness, four synthetic assets and the language selector. The user is performing a microphone check. Full browser voice playback, interruption and confirmed-ticket acceptance remain pending; complete English/Hindi/Hinglish coverage is not yet established. Earlier sandbox browser/port restrictions do not describe this successful external page-load check.
- Backend Mypy could not be rerun because the checker executable is absent from this environment. The development lockfile and CI workflow include it.
- `.env` is untracked. A changed-file credential-pattern scan found no credential literals; the actual `.env` was not printed. No deployment, upload, post, visibility change or Git push was performed.


## Browser connection regression follow-up

The browser's generic lost-connection report did not expose its close code, and the initial backend listener was IPv4-only while the browser used `localhost`. The development launcher now uses dual-loopback `localhost` binding, and the frontend reports failure phase and close codes. An attempt-generation guard prevents cancelled permission requests from creating a late session. Text-only startup is explicit, requests no microphone/worklet, and uses the same authenticated socket and actual provider/TTS path. No authentication or Origin check was relaxed. A controlled restart of the existing development process is required for the listener change.

Frontend regression tests exercise real hook startup in a stubbed browser environment: text mode creates no microphone/worklet, sends text over the socket, and sends/clears heartbeats; cancelling pending microphone permission stops late tracks and opens no socket. Direct browser inspection failed with an expired continuation, and a local authenticated smoke from this sandbox failed at `ConnectError`. Therefore the observed browser root cause is not conclusively established; retry evidence is still required. No extra Sarvam API requests were made.


### Same-origin WebSocket repair

Independent Dia testing reproduced close code 1006 with no backend handshake even after both IPv4/IPv6 loopback listeners were confirmed. Dual-loopback binding alone was therefore insufficient. The frontend now opens its default socket on `window.location.origin`; Next's external `/ws` rewrite forwards to the fixed `127.0.0.1:8000` backend. Language query, original Origin and Cookie are forwarded without weakening backend admission or limits. Explicit `NEXT_PUBLIC_API_URL` overrides remain direct and do not use the proxy. REST remains on its existing API origin.

Tests cover default same-origin WS/WSS URL selection, direct overrides, language queries and fixed rewrite configuration. Browser verification of the actual proxied handshake is pending a controlled frontend restart by the operator. No server restart, browser action or Sarvam API call was performed for this repair.

### Verified Dia connection repair (December 26, 2026)

The real Dia browser reproduced close code 1006 even after dual-loopback and same-origin routing were confirmed. Sanitized local WebSocket diagnostics identified the underlying failure: `websockets.exceptions.SecurityError: line too long`, before application admission. Localhost browser cookies can accumulate across development apps; no actual cookie contents were inspected. The development launcher now uses a bounded 16 KiB handshake-line allowance, retains the original session and frame limits, and binds only IPv4/IPv6 loopback without Uvicorn’s single-socket reload supervisor. Restart the backend after source changes. The same-origin proxy and original authorization checks remain in place.

Verified in actual Dia: text-only session connected, listening, and text input enabled without requesting a microphone. A separate real proxied handshake with a synthetic 10,000-byte padding cookie successfully received ready/listening; missing authorization cookie and invalid Origin each returned HTTP 403. No additional provider calls were needed for these checks. Full microphone conversation, playback and distinct language acceptance still require end-to-end confirmation.


## Vertical product focus and observed incident workflow

The entry is a multilingual voice-to-action incident copilot for India’s frontline warehouse and field-service workers. Sarvam already advertises voice agents, tools, workflows and analytics; the differentiator is the specialized evidence-first maintenance desk and supervisor handover, not a claim that Sarvam cannot implement it. [Official platform scope](https://docs.sarvam.ai/voice-agents/introduction), [product overview](https://www.sarvam.ai/products/voice-agents).

A real Hinglish browser turn was observed in session prefix `755cf6ee`: STT 630 ms, LLM 405 ms, TTS 1,027 ms and first audio 2,773 ms. These are one-turn UI observations, not distributional or acoustic benchmarks. They do not establish a complete confirmed-ticket flow or all-language coverage. The original report exposed two workflow problems: spoken `CV04` did not resolve to `CV-04`, and drafting was rejected because both `draft_ticket` and `create_ticket` were disabled by local policy. These policy settings must remain unchanged by development or automatic recovery.

For an owner-authorized ticket-creation demo, review Permissions and explicitly enable both drafting and ticket creation before starting. They remain distinct from the per-draft confirmation requirement. Leave them disabled to demonstrate the blocked-action path. No voice report, correction, permission preset or handover action may bypass the active-draft confirmation boundary.

## Final operations iteration – December 26

- Real Dia microphone evidence: Hinglish input was transcribed and a measured speech reply was prepared. One observed turn reported STT 630 ms, LLM 405 ms, TTS 1,027 ms and first audio 2,773 ms. These are single observations, not latency benchmarks.
- The prior rejected drafting attempts were correctly blocked by the configured workspace policy: drafting and creation were disabled. No policy was bypassed or changed. In a disposable test database, a normalized synthetic asset report flows through one verified lookup, one existing-ticket check, then one guarded draft. A durable ticket is written only after confirmation. When draft permission is disabled, the flow stops and reports that reason.
- New authenticated Operations overview and Session history return real session/incident records. Dia verified five persisted sessions, one actual blocked case, zero tickets, recorded timing, a handover panel and drill-down to the historical session. The desk does not represent a created ticket as a completed repair. Older language metadata may be unknown.
- Validation: 58 backend tests, 26 frontend tests, Ruff checks/formatting, ESLint, strict TypeScript and isolated frontend production build. No paid services or extra real Sarvam calls were needed for this iteration.
- Final live demo still needs explicit permission setup (enable draft/create in the local Permissions screen if intended), one end-to-end synthetic confirmed ticket, distinct language verification as desired, baseline reuse confirmation, public repository/demo/video and final submission. Nothing is published automatically.

### Real Sarvam isolated action acceptance

A final live synthetic report with a disposable SQLite database exposed a misformatted model lookup. Fennvox now detects complete, unique known asset identifiers in technician text and canonicalizes the lookup instead of trusting model formatting. The corrected live English text turn produced verified `lookup_equipment`, `list_existing_tickets` and `draft_ticket` success in 6.17 seconds. Ticket count was **0** before explicit test confirmation and **1** after confirmation. The temporary operations report showed one confirmed ticket and no pending or blocked cases. The engine generated 39 audio chunks; simulated playback acknowledgments verified transport orchestration, not audible quality. The temporary database was removed and the user's actual demo database remained unchanged. Earlier Hinglish microphone evidence and Hindi STT/TTS smoke were separately observed.

## Reusable agent assets (December 26)

Fennvox now supports user-reviewed contexts compiled from ordinary-language descriptions using Groq. A user can supply facts, answer clarification questions, review a draft, save an asset and select it before a Sarvam conversation. The built-in maintenance agent remains the flagship vertical workflow; custom factory helpdesk, receptionist and consultant profiles are informational only, with no external actions. This demonstrates a transparent authoring-to-runtime separation rather than claiming that generic voice agent construction is novel. Groq structured draft validation and the live Sarvam scoped reply were checked with fictional material, and the Dia editor visibly generated a draft and questions. No test assets were saved in the actual workspace.


### December 26 recording-ready checkpoint

- Backend: 62 tests; Ruff checks and format passed. Frontend: 27 tests; ESLint, strict TypeScript and isolated production build passed. Backend Mypy remains a CI check, not locally verified.
- The landing has a static, explicitly illustrative workspace image, real provider wordmarks, responsive original architectural illustration panels and the approved mascot. See [UI provenance](ui-provenance.md). The real interactive engine remains in the playground.
- The real Hinglish browser turn, separate Hindi API smoke and isolated English text-to-confirmed-ticket test are distinct. Do not claim three fully validated microphone workflows or production-grade performance.
- Recording preflight: the local demo database had no existing tickets and all four typed tool permissions were enabled. The owner should perform one real synthetic CV-04 conversation and explicitly approve the correct draft before recording its resulting ticket and evidence. Do not clear the existing database automatically.
- The [recording plan and leaderboard form guide](DEMO.md) is ready. No public visibility change, hosted service, uploaded video or submission is claimed.
