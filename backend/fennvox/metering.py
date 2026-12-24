"""Append-only per-turn measurements, separate from future pricing or billing."""

import uuid
from dataclasses import dataclass, field


@dataclass
class TurnMeter:
    session_id: str
    provider: str
    model: str
    source: str
    id: str = field(default_factory=lambda: str(uuid.uuid4()))
    metrics: dict = field(default_factory=dict)
    tokens: dict = field(default_factory=lambda: {"input": 0, "output": 0})
    usage_reports: int = 0
    outcome: str = "completed"

    def add_usage(self, usage: dict) -> None:
        self.usage_reports += 1
        for key in self.tokens:
            self.tokens[key] += max(0, int(usage.get(key, 0)))

    def record(self) -> dict:
        known = self.usage_reports > 0 or not self.metrics.get("llm_calls", 0)
        return {
            "id": self.id,
            "session_id": self.session_id,
            "provider": self.provider,
            "model": self.model,
            "source": self.source,
            "outcome": self.outcome,
            "usage_complete": self.usage_reports >= self.metrics.get("llm_calls", 0),
            "input_tokens": self.tokens["input"] if known else None,
            "output_tokens": self.tokens["output"] if known else None,
            "audio_input_seconds": self.metrics.get("audio_input_seconds", 0),
            "audio_output_seconds": self.metrics.get("audio_output_seconds", 0),
            "stt_ms": self.metrics.get("stt_ms", 0),
            "llm_ms": self.metrics.get("llm_ms", 0),
            "tts_ms": self.metrics.get("tts_ms", 0),
            "tool_ms": self.metrics.get("tool_ms", 0),
        }
