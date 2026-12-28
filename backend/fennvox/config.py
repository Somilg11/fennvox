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
    # A public demo: nobody can create a company, and the sign-in page shows a viewer account
    # that can look at a sample factory and change nothing.
    demo_mode: bool = False
    viewer_email: str = "viewer@fennvox.example"
    viewer_password: str = "explore-fennvox"
    # Calls from one network address before it has to wait an hour. Signed-in admins have no limit.
    calls_per_visitor: int = Field(default=5, ge=1, le=1000)
    # Call time per day for the whole server, so the speech credits cannot run out in one day.
    daily_call_minutes: int = Field(default=60, ge=1, le=1440)
    # The header in which the host gives the visitor's address. The host must set it itself.
    client_ip_header: str = "x-real-ip"
    # Shows the playground, agents, analytics, usage and architecture to signed-in admins.
    developer_mode: bool = False
    silence_ms: int = Field(default=1000, ge=160, le=2000)
    pre_roll_ms: int = Field(default=576, ge=32, le=1000)
    max_utterance_ms: int = Field(default=20000, ge=1000, le=30000)
    max_sessions: int = Field(default=4, ge=1, le=20)
    session_seconds: int = Field(default=300, ge=60, le=900)

    @property
    def signup_open(self) -> bool:
        return self.allow_signup and not self.demo_mode

    @property
    def origins(self) -> list[str]:
        return [item.strip().rstrip("/") for item in self.origin.split(",") if item.strip()]

    def api_key(self, provider: str | None = None) -> str:
        """The key of the conversation provider, or of the one named."""
        from dotenv import dotenv_values

        name = f"{(provider or self.provider).upper()}_API_KEY"
        return os.getenv(name, "") or str(dotenv_values(".env").get(name) or "")
