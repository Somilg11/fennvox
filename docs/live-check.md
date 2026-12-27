# Live acceptance procedure

Status: not executed in the implementation environment. Do not mark an item passed from a mocked test.

## Prepare

1. Run setup on a laptop with network access. Retain `models/manifest.json` and model cards.
2. Put an authorized provider key in `.env`. Do not paste it into logs or screenshots.
3. Start `scripts/dev.sh`. Visit `http://localhost:3000/admin#new`, create a company and open its call link. Verify `/api/health` shows `"ready": true`.
4. Note CPU/RAM, OS, browser version, provider/model, microphone/headphone type, AudioContext sample rate and output-device rate. Start with headphones and a quiet room.
5. Record the initial ticket count. Use a fresh database only if deleting existing calls and tickets is acceptable.

## Exercise

| Case | Procedure | Pass condition |
| --- | --- | --- |
| Permission | Refuse mic access, retry and grant | Clear error, no hidden capture, subsequent start works |
| Complete issue | Report grinding Conveyor 04, high urgency | Lookup matches CV-04, grounded location/status, draft has correct issue/urgency |
| Missing information | Report only forklift needs attention | Asks issue and urgency before drafting |
| Unknown asset | Say asset ZZ-99 | No fabricated equipment facts or created ticket |
| Barge-in | Speak correction during an audible answer | Old playback stops, new final transcript arrives, no stale audio returns |
| Noise | Short noise or click | No completed transcript from a single VAD frame; note whether it interrupted playback |
| Review | Change asset or issue before confirming | New draft matches correction; previous confirmation grant is invalid |
| Negative confirmation | Say “Do not confirm ticket” | No create result, ticket count unchanged |
| Explicit confirmation | Say “confirm ticket”, or press button | Exactly one database ticket, actual result ID displayed and spoken |
| Repeat | Confirm again | Same existing ID, no second ticket |
| Reconnect | Disconnect/restart the backend during a response | Mic is released on close, clear error, new call is isolated, history retained |
| Provider failure | Configure an invalid key locally, then restart | Safe error, no fabricated action claim, connection recovers for later turns |
| Session end | End call while speaking | Scheduled sources stop and browser mic indicator clears |
| Capture rates | Repeat at available 44.1/48 kHz device rates | Correct timing and intelligible transcripts, no skipped sequence errors |
| Provider swap | Repeat complete issue on Gemini then Groq | Equivalent tool behavior and confirmation guard; select supported model IDs |

Use a separate asset or database for each successful creation. The MVP intentionally blocks a second open ticket per asset.

## Measure

Run at least 20 warm-model turns before interpreting a p95. This is a suggested protocol, not a recorded sample count. Repeat with multiple speakers and background noise before making robustness claims. Compare several silence thresholds, noting premature cutoffs and latency.

Run `PYTHONPATH=backend .venv/bin/python scripts/evaluate.py`. Preserve output, model manifest, configuration without secrets, and manual case outcomes. Generated-Piper fixture WER is a synthetic-domain check. Record a separate opt-in, labeled microphone set for human WER if needed; raw retention stays disabled in the app.

First-audio and stop values are server-to-browser acknowledgment timings, not acoustic measurements. Measure speaker stop separately with opt-in hardware capture if needed. Do not silently mix text turns, scripted tools, generated speech and real microphone results.

## Results to fill after execution

- Environment and model revisions: pending.
- Case pass/fail and evidence: pending.
- Human microphone reference/transcript WER: pending.
- Live LLM task completion numerator/denominator: pending.
- First-audio p50/p95 and sample count: pending.
- Interruption stop p50/p95 and sample count: pending.
- Echo behavior with headphones and speakers: pending.
