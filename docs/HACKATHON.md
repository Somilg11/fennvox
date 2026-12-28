# Sarvam integration and project provenance

Fennvox's flagship use case is multilingual, evidence-first incident intake for warehouse and field-service teams. The contribution for the Sarvam Year-End Hackathon is the integration of Saaras STT, Sarvam 105B and Bulbul TTS into the local voice engine, with language-aware conversations, validated maintenance actions, reviewed machine details, incident history, observability and a responsive product interface.

## Provenance

The pre-event baseline is commit `c12f6e4` (December 24, 2026, 19:43 IST). It contains the original local engine, SQLite workflow and UI. The Sarvam integration and subsequent feature work are separate commits dated during the event. The baseline is disclosed so the scope of new work is clear. The proposed track is Open Initiative; reuse eligibility should be confirmed with the organizers.

## Provider integration

| Product | Model | Role |
| --- | --- | --- |
| Saaras | `saaras:v4` | Final utterance transcription, including code-mixed speech |
| Sarvam 105B | `sarvam-105b` | Bounded, typed maintenance-tool decisions |
| Bulbul | `bulbul:v3` | Speech synthesis of grounded responses |
| Document AI | Parse, default model | Reads a machine manual (PDF or photo) into notes an admin checks |
| Token Factory | `gemma4` | Drafts machine details and how-to steps as strict JSON from those notes |
| Mayura | `mayura:v1` | Shows tickets in 11 languages, with the reported words kept below |
| Prism | `sarvam-prism` | Marks tickets that sound dangerous for people but were not reported as critical |
| Dictate | `/v2/dictate` | Writes a mechanic's spoken repair note when a ticket is closed |

Browser microphone audio uses versioned PCM frames and WebSockets; speech requests and sentence synthesis use Sarvam REST. The local engine performs validation, access policy and persistence.

## Verification

- English: a real Sarvam text session completed the synthetic equipment lookup, existing-ticket check and draft, producing zero tickets before confirmation and one after.
- Hindi: bounded real STT and TTS smoke requests passed with synthetic audio.
- Hinglish: a real browser microphone turn produced observed STT, LLM and TTS timings. Distinct full microphone-to-ticket acceptance in each language is not yet established.
- December 27, 2026: real Document AI, Token Factory and Mayura requests passed in a browser run with a synthetic one-page Hindi and English manual and three synthetic tickets. Translation quality was not reviewed by native speakers of every language.
- Automated tests exercise actual SQLite and transport code with mocked provider contracts. Landing analytics and the dashboard image use clearly labeled illustrative data.

## References

- [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon)
- [Official FAQ](https://www.sarvam.ai/year-end-hackathon/faq)
- [Sarvam documentation](https://docs.sarvam.ai/)
