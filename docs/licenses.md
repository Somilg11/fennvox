# Dependencies and model provenance

No model weights are committed. `scripts/download_models.py` explicitly downloads pretrained weights and stores source revisions and SHA-256 hashes in `models/manifest.json`. Keep that manifest and the downloaded voice card with any reproduced measurement. The first Whisper download resolves the upstream revision, then subsequent downloads reuse that recorded immutable revision. Silero uses release tag `v6.0`; Piper voice uses immutable revision `5b44ec7bab7c5822cfec48fbd5aa99db71a823d6`.

| Component | License / source | Treatment |
| --- | --- | --- |
| FastAPI | MIT, [repository](https://github.com/fastapi/fastapi) | Installed Python dependency |
| Pydantic and pydantic-settings | MIT, [Pydantic](https://github.com/pydantic/pydantic) | Runtime argument/configuration validation |
| Uvicorn and Starlette | BSD-3-Clause, [Uvicorn](https://github.com/encode/uvicorn), [Starlette](https://github.com/encode/starlette) | ASGI transport and middleware |
| aiosqlite | MIT, [repository](https://github.com/omnilib/aiosqlite) | Async SQLite operations |
| NumPy / SciPy | BSD-3-Clause, [NumPy](https://github.com/numpy/numpy), [SciPy](https://github.com/scipy/scipy) | Numeric audio handling and offline polyphase resampling |
| OpenAI Python client | Apache-2.0, [repository](https://github.com/openai/openai-python) | Async wire client for all three provider adapters |
| Faster Whisper | MIT, [repository](https://github.com/SYSTRAN/faster-whisper) | Local transcription wrapper |
| CTranslate2 | MIT, [repository](https://github.com/OpenNMT/CTranslate2) | Native Whisper inference |
| Whisper / converted base.en weights | MIT, [upstream](https://github.com/openai/whisper), [converted model](https://huggingface.co/Systran/faster-whisper-base.en) | Downloaded locally, never trained here |
| Silero VAD code and ONNX model | MIT, [repository](https://github.com/snakers4/silero-vad) | Direct ONNX inference, own per-session state |
| ONNX Runtime | MIT, [repository](https://github.com/microsoft/onnxruntime) | Local VAD and Piper inference |
| Piper 1.3.0 | GPL-3.0-or-later, [version metadata](https://pypi.org/project/piper-tts/1.3.0/), [repository](https://github.com/OHF-Voice/piper1-gpl) | Explicit voice dependency, no runtime code copied into this repo |
| espeak-ng, bundled by Piper | GPL-3.0-or-later, [repository](https://github.com/espeak-ng/espeak-ng) | Phonemization, distributed as part of Piper wheels |
| en_US-ljspeech-medium | [voice card](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/ljspeech/medium/MODEL_CARD), [voice collection](https://huggingface.co/rhasspy/piper-voices) | Collection metadata MIT; card identifies LJSpeech dataset as public domain. Card is downloaded beside weights |
| LJ Speech dataset | Public domain per [dataset publisher](https://keithito.com/LJ-Speech-Dataset/) | Voice training provenance, no training performed here |
| PyAV / FFmpeg in wheels | PyAV BSD-3-Clause, [license notes](https://pyav.org/docs/stable/overview/installation.html) | Transitive Faster Whisper dependency. FFmpeg obligations vary by wheel build |
| Next.js / React / Tailwind | MIT, [Next.js](https://github.com/vercel/next.js), [React](https://github.com/facebook/react), [Tailwind](https://github.com/tailwindlabs/tailwindcss) | Frontend framework and styles |
| shadcn/ui component patterns / Radix | MIT, [shadcn](https://github.com/shadcn-ui/ui), [Radix](https://github.com/radix-ui/primitives) | Local Button/Card/Badge primitives and Radix Slot |
| affectUI free Button and Badge | MIT, [upstream](https://github.com/flohoeller/affectui), [local notice](../frontend/licenses/affectui.txt) | Source copied into `frontend/components/ui/affect-button.tsx` and `affect-badge.tsx`; Button mount scheduling adapted for current lint rules |
| Big Shoulders | SIL OFL 1.1, [repository](https://github.com/xotypeco/big_shoulders), [local notice](../frontend/licenses/big-shoulders.txt) | Self-hosted Latin subset for landing page headings |
| Lucide | ISC, [repository](https://github.com/lucide-icons/lucide) | Interface icons |
| Supplied logo | User-supplied `logo.png` | No additional ownership or redistribution rights are asserted |

Piper's GPL applies independently of a voice's dataset license. Do not label a bundled fennvox distribution as permissive-only. Redistribution of Piper/espeak-ng binaries, combined software or container images may carry corresponding-source, notice and license obligations. Review exact versions and distribution form. The project does not provide a proprietary-licensing exception or claim that an optional dependency avoids GPL obligations.

The voice collection's general license does not override each voice's model card or dataset terms. Lessac, LibriTTS and other voices can differ. Keep attribution and model cards for any replacement voice. Provider APIs have their own terms, data handling and quotas. Synthetic fixtures contain generated speech only, not technician recordings.

The table covers direct dependencies and important native/model dependencies, not an exhaustive audit of every wheel's bundled library. Inspect the exact artifacts in the lockfiles before redistribution. A project-wide distribution license has not been selected in this initial implementation.
