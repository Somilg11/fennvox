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
    # Drafts machine details, through Sarvam's Token Factory.
    writer_model: str = "gemma4"
    sarvam_speaker: str = "shubh"
    database: str = "data/fennvox.sqlite3"
    whisper_model: str = "models/whisper-base.en"
    vad_model: str = "models/silero_vad.onnx"
    piper_model: str = "models/en_US-ljspeech-medium.onnx"
    # Every address people open, separated by commas. Phones need an https one.
    origin: str = "http://localhost:3000"
    # Turn off once your companies exist, so strangers cannot create one and use your credits.
    allow_signup: bool = True
    # Shows the playground, agents, analytics, usage and architecture to signed-in admins.
    developer_mode: bool = False
    silence_ms: int = Field(default=640, ge=160, le=2000)
    pre_roll_ms: int = Field(default=256, ge=32, le=1000)
    max_utterance_ms: int = Field(default=20000, ge=1000, le=30000)
    max_sessions: int = Field(default=4, ge=1, le=20)
    session_seconds: int = Field(default=900, ge=60, le=1800)

    @property
    def origins(self) -> list[str]:
        return [item.strip().rstrip("/") for item in self.origin.split(",") if item.strip()]

    def api_key(self, provider: str | None = None) -> str:
        """The key of the conversation provider, or of the one named."""
        from dotenv import dotenv_values

        name = f"{(provider or self.provider).upper()}_API_KEY"
        return os.getenv(name, "") or str(dotenv_values(".env").get(name) or "")
