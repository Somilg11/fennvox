import os
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="FENNVOX_", env_file=".env", extra="ignore")
    provider: Literal["gemini", "groq", "openai", "sarvam"] = "gemini"
    model: str = "gemini-2.5-flash"
    language: Literal["en-IN", "hi-IN", "hinglish"] = "en-IN"
    sarvam_stt_model: str = "saaras:v4"
    sarvam_tts_model: str = "bulbul:v3"
    asset_builder_model: str = "openai/gpt-oss-20b"
    sarvam_speaker: str = "shubh"
    database: str = "data/fennvox.sqlite3"
    whisper_model: str = "models/whisper-base.en"
    vad_model: str = "models/silero_vad.onnx"
    piper_model: str = "models/en_US-ljspeech-medium.onnx"
    origin: str = "http://localhost:3000"
    silence_ms: int = Field(default=640, ge=160, le=2000)
    pre_roll_ms: int = Field(default=256, ge=32, le=1000)
    max_utterance_ms: int = Field(default=20000, ge=1000, le=30000)
    max_sessions: int = Field(default=2, ge=1, le=4)
    session_seconds: int = Field(default=900, ge=60, le=1800)

    def api_key(self) -> str:
        from dotenv import dotenv_values

        return os.getenv(f"{self.provider.upper()}_API_KEY", "") or str(
            dotenv_values(".env").get(f"{self.provider.upper()}_API_KEY") or ""
        )
