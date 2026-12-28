"""Warm model handles and isolated recurrent VAD state. Inference runs on bounded workers."""

import asyncio
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import numpy as np

from .config import Settings
from .sarvam import EnergyVAD, SarvamSpeech


class VADState:
    def __init__(self, session: Any) -> None:
        self.session = session
        self.state = np.zeros((2, 1, 128), dtype=np.float32)
        self.context = np.zeros((1, 64), dtype=np.float32)

    def probability(self, frame: np.ndarray) -> float:
        audio = np.concatenate([self.context, frame.reshape(1, -1)], axis=1)
        out, self.state = self.session.run(
            None, {"input": audio, "state": self.state, "sr": np.array(16000, dtype=np.int64)}
        )
        self.context = audio[:, -64:].copy()
        return float(out.item())


class Models:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.speech = SarvamSpeech(settings) if settings.provider == "sarvam" else None
        self.ready = False
        self.error: str | None = None
        self.stt_pool = ThreadPoolExecutor(1, thread_name_prefix="whisper")
        self.tts_pool = ThreadPoolExecutor(1, thread_name_prefix="piper")
        self.vad_pool = ThreadPoolExecutor(1, thread_name_prefix="vad")
        self.whisper: Any = None
        self.piper: Any = None
        self.vad: Any = None

    def load(self) -> None:
        if self.speech:
            self.ready = bool(self.settings.api_key())
            self.error = None if self.ready else "Set SARVAM_API_KEY in the server .env file."
            return
        try:
            import onnxruntime as ort
            from faster_whisper import WhisperModel
            from piper import PiperVoice

            for path in (
                self.settings.whisper_model,
                self.settings.vad_model,
                self.settings.piper_model,
            ):
                if not Path(path).exists():
                    raise FileNotFoundError("Run scripts/download_models.py first")
            options = ort.SessionOptions()
            options.intra_op_num_threads = options.inter_op_num_threads = 1
            self.vad = ort.InferenceSession(
                self.settings.vad_model, sess_options=options, providers=["CPUExecutionProvider"]
            )
            self.whisper = WhisperModel(
                self.settings.whisper_model,
                device="cpu",
                compute_type="int8",
                cpu_threads=4,
                num_workers=1,
            )
            self.piper = PiperVoice.load(self.settings.piper_model)
            VADState(self.vad).probability(np.zeros(512, dtype=np.float32))
            list(self.whisper.transcribe(np.zeros(16000, dtype=np.float32), language="en")[0])
            list(self.piper.synthesize("Ready."))
            self.ready = True
        except ModuleNotFoundError as exc:
            self.error = f"Missing local voice dependency: {exc.name}. Run ./scripts/setup.sh."
        except Exception as exc:
            self.error = f"Voice models unavailable ({type(exc).__name__}). Run model setup."

    async def transcribe(
        self, audio: np.ndarray, language: str = "en-IN", terms: list[str] | None = None
    ) -> str:
        if self.speech:
            return await self.speech.transcribe(audio, language, terms)

        def run() -> str:
            segments, _ = self.whisper.transcribe(
                audio, language="en", beam_size=1, condition_on_previous_text=False
            )
            return " ".join(segment.text.strip() for segment in segments).strip()

        return await asyncio.get_running_loop().run_in_executor(self.stt_pool, run)

    async def synthesize(self, text: str, language: str = "en-IN") -> tuple[bytes, int]:
        if self.speech:
            return await self.speech.synthesize(text, language)

        def run() -> tuple[bytes, int]:
            chunks = list(self.piper.synthesize(text))
            return b"".join(c.audio_int16_bytes for c in chunks), self.piper.config.sample_rate

        return await asyncio.get_running_loop().run_in_executor(self.tts_pool, run)

    async def probability(self, state: VADState | EnergyVAD, frame: np.ndarray) -> float:
        return await asyncio.get_running_loop().run_in_executor(
            self.vad_pool, state.probability, frame
        )

    def close(self) -> None:
        for pool in (self.stt_pool, self.tts_pool, self.vad_pool):
            pool.shutdown(wait=False, cancel_futures=True)
