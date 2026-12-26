# Fennvox — December 26 progress update and demo recording

## Before recording

- Open http://localhost:3000 and verify that the engine is online. If stopped, run `./scripts/dev.sh --sarvam` from the repository root.
- Use headphones, a quiet room, and a screen recorder that captures both microphone and desktop audio. Never show .env or API keys.
- Choose **Warehouse maintenance** in the playground and select **Hinglish** before starting. The recording preflight verified all four permissions enabled and zero synthetic tickets. Check again if you made practice calls; if CV-04 already has a ticket, use a different synthetic asset such as FL-12.
- Record a real session, not the illustrative landing preview. If the microphone fails, use the actual text session fallback and explain the mode. Do not simulate a successful write.
- The flagships are incident intake, evidence, approved actions and handover. User-reviewed custom agent contexts are informational only, not external-action agents.

## 2–3 minute recording script

| Time | Show | Say |
| --- | --- | --- |
| 0:00–0:20 | Landing hero and Open playground | Hi, I'm Somil. Fennvox turns spoken maintenance reports into verified, actionable incidents for frontline teams. Instead of stopping at a voice chatbot, it checks actual equipment records and keeps humans in control. |
| 0:20–1:20 | Warehouse maintenance, Hinglish, start voice session | Conveyor CV-04 se grinding noise aa rahi hai. Urgency high hai. |
| | Show real transcript, equipment lookup, existing-ticket check and draft. Confirm only after the correct draft is displayed. | The agent verified the equipment, checked existing tickets and prepared a draft. It cannot create a ticket without my confirmation. |
| 1:20–1:50 | End session, Session history, actual tool trace and ticket ID; Overview/handover | Every action has evidence. The supervisor can see the transcript, what the agent looked up and the outcome, not just an AI-generated summary. |
| 1:50–2:20 | Engine architecture, Pipeline and action boundaries | Saaras transcribes the audio, Sarvam 105B makes typed tool decisions, and Bulbul speaks the response. FastAPI validates actions, SQLite stores evidence, and the WebSocket pipeline handles interruption and ordered playback. |
| 2:20–2:40 | Return to the landing or overview | During this hackathon I extended an existing local voice engine with Sarvam integrations and multilingual workflows. The goal is simple: speak naturally, verify the facts, and confirm the next action. |

Use the actual ticket ID shown in the app, not a fabricated ID. If you demonstrate barge-in, wait until an audible response and speak a correction; review the corrected draft. If a provider or microphone error appears, show the real text-session fallback and be honest about the limitation.

## Today's leaderboard update

Open https://www.sarvam.ai/year-end-hackathon#update

- Registered email: exactly the email used on Luma.
- Name: Somil Gupta.
- Team name: blank if solo. Discord username: your actual handle.
- GitHub repo (public): https://github.com/Somilg11/fennvox (visibility must be explicitly approved and changed before this counts).
- Live link: leave blank until a working publicly accessible demo exists; localhost is not a public demo.
- Demo video: paste the actual accessible recording URL after uploading.
- Products: **Sarvam 105B, Saaras, Bulbul**. Do not select unrelated Sarvam products or the separate Voice Agents platform.
- Main track at final submission: **Open Initiative**.
- Today's update is for leaderboard points, not the final entry. The official FAQ says the event ends at midnight Dec 29–30 IST; final submission instructions come via Discord.

Suggested description if the final form asks:

> Fennvox is an evidence-first multilingual voice-to-action copilot for frontline maintenance teams. Technicians report equipment incidents in Hindi, English or Hinglish; SaaRas STT transcribes their speech, Sarvam 105B selects validated tools, and Bulbul TTS speaks the grounded response. The application verifies the asset, checks existing tickets and prepares a draft requiring explicit approval before any synthetic maintenance ticket is created. A Next.js workspace, FastAPI, WebSockets and SQLite retain an inspectable transcript, tool trace and supervisor handover. The hackathon work extends a disclosed Dec 24 local-engine baseline with Sarvam integration, multilingual handling and the new workflows. The demo uses synthetic data.

Official sources: [event and update form](https://www.sarvam.ai/year-end-hackathon), [FAQ](https://www.sarvam.ai/year-end-hackathon/faq).
