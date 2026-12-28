"""Bounded REST speech adapters. No provider retries or synthetic runtime audio."""

import base64
import io
import json
import wave

import httpx
import numpy as np

from .config import Settings


class EnergyVAD:
    """Finds speech in factory noise by learning the noise; not a learned VAD model.

    A fixed loudness never sees the end of speech beside a running machine. This one compares
    each frame with the background in 100 voice bands and follows that background as it changes.
    """

    QUIET = 0.012  # Softer than this is never speech.
    START, STAY = 0.4, 0.18  # How far above the background, by a log-likelihood measure.
    # Bangs and clanks are shorter than words. A quiet room needs less proof.
    BURST, BURST_QUIET = 8, 3
    LEARN = 15  # The first half second only shows what the place sounds like.
    BLOCK = 20  # Frames. The softest moment of the last few blocks is background.

    def __init__(self) -> None:
        self.window = np.hanning(512)
        self.power: np.ndarray | None = None
        self.noise = self.low = np.zeros(100)
        self.lows: list[np.ndarray] = []
        self.levels: list[float] = []
        self.level = self.background = 1.0
        self.frames = self.run = 0

    def probability(self, frame: np.ndarray) -> float:
        level = float(np.sqrt(np.mean(frame * frame)))
        # 300 to 3400 Hz: voices, without most of the hum of motors.
        now = np.abs(np.fft.rfft(frame * self.window))[10:110] ** 2 + 1e-9
        if self.power is None:
            self.power = self.noise = self.low = now
        self.power = 0.6 * self.power + 0.4 * now
        self.low = np.minimum(self.low, self.power)
        self.level = min(self.level, level)
        self.frames += 1
        if self.frames <= self.LEARN:
            self.noise = self.noise + (now - self.noise) / self.frames
            return 0.0
        if self.frames % self.BLOCK == 0:
            self.lows = [*self.lows[-3:], self.low]
            self.levels = [*self.levels[-3:], self.level]
            self.background = min(self.levels)
            self.low, self.level = self.power, level
            if len(self.lows) == 4:  # A machine that starts becomes background in 3 seconds.
                self.noise = np.maximum(self.noise, 2 * np.min(self.lows, axis=0))
        ratio = self.power / self.noise
        score = float(np.mean(np.where(ratio > 1, ratio - np.log(ratio) - 1, 0)))
        if score < self.STAY:
            self.noise = 0.93 * self.noise + 0.07 * self.power
        self.run = self.run + 1 if level >= self.QUIET and score >= self.STAY else 0
        if self.run < (self.BURST_QUIET if self.background < 0.004 else self.BURST):
            return 0.0
        return 0.9 if score >= self.START else 0.5


class SarvamSpeech:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.client = httpx.AsyncClient(
            base_url="https://api.sarvam.ai",
            timeout=20,
            headers={"api-subscription-key": settings.api_key()},
        )

    async def transcribe(
        self, audio: np.ndarray, language: str, terms: list[str] | None = None
    ) -> str:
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
                # Names Saaras would not know: this company's machines. It accepts 50.
                **({"keyterms": json.dumps(terms[:50], ensure_ascii=False)} if terms else {}),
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
