"""Bounded REST speech adapters. No provider retries or synthetic runtime audio."""

import base64
import io
import wave

import httpx
import numpy as np

from .config import Settings


class EnergyVAD:
    """Per-session energy endpointing for hosted speech; not a learned VAD model."""

    def probability(self, frame: np.ndarray) -> float:
        return 0.9 if float(np.sqrt(np.mean(frame * frame))) >= 0.012 else 0.0


class SarvamSpeech:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.client = httpx.AsyncClient(
            base_url="https://api.sarvam.ai",
            timeout=20,
            headers={"api-subscription-key": settings.api_key()},
        )

    async def transcribe(self, audio: np.ndarray, language: str) -> str:
        if not 0 < len(audio) <= 480000:
            raise ValueError("Sarvam utterance must be at most 30 seconds")
        output = io.BytesIO()
        with wave.open(output, "wb") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(16000)
            wav.writeframes((np.clip(audio, -1, 1) * 32767).astype("<i2").tobytes())
        response = await self.client.post(
            "/speech-to-text",
            files={"file": ("utterance.wav", output.getvalue(), "audio/wav")},
            data={
                "model": self.settings.sarvam_stt_model,
                "language_code": "unknown" if language == "hinglish" else language,
                "mode": "codemix" if language == "hinglish" else "transcribe",
            },
        )
        response.raise_for_status()
        transcript = response.json().get("transcript")
        if not isinstance(transcript, str) or len(transcript) > 8000:
            raise ValueError("Invalid Sarvam transcript")
        return transcript.strip()

    async def synthesize(self, text: str, language: str) -> tuple[bytes, int]:
        if not 0 < len(text) <= 2500:
            raise ValueError("Sarvam synthesis text exceeds limit")
        response = await self.client.post(
            "/text-to-speech",
            json={
                "text": text,
                "language_code": "hi-IN" if language == "hinglish" else language,
                "model": self.settings.sarvam_tts_model,
                "speaker": self.settings.sarvam_speaker,
                "speech_sample_rate": 24000,
                "output_audio_codec": "wav",
            },
        )
        response.raise_for_status()
        audios = response.json().get("audios")
        if not isinstance(audios, list) or not 1 <= len(audios) <= 8:
            raise ValueError("Invalid Sarvam audio response")
        pcm = bytearray()
        for encoded in audios:
            if not isinstance(encoded, str) or len(encoded) > 4_000_000:
                raise ValueError("Sarvam audio exceeds limit")
            raw = base64.b64decode(encoded, validate=True)
            with wave.open(io.BytesIO(raw), "rb") as wav:
                if (wav.getnchannels(), wav.getsampwidth(), wav.getframerate()) != (1, 2, 24000):
                    raise ValueError("Expected mono PCM16 WAV at 24 kHz")
                pcm.extend(wav.readframes(wav.getnframes()))
            if len(pcm) > 4_000_000:
                raise ValueError("Sarvam PCM exceeds limit")
        if not pcm:
            raise ValueError("Empty Sarvam audio")
        return bytes(pcm), 24000
