import base64
import io
import json
import wave

import httpx
import numpy as np
import pytest
from fennvox.config import Settings
from fennvox.language import question, result_speech
from fennvox.models import Models
from fennvox.sarvam import EnergyVAD, SarvamSpeech


def wav():
    output = io.BytesIO()
    with wave.open(output, "wb") as audio:
        audio.setnchannels(1)
        audio.setsampwidth(2)
        audio.setframerate(24000)
        audio.writeframes(bytes(480))
    return base64.b64encode(output.getvalue()).decode()


@pytest.mark.parametrize("language", ["en-IN", "hi-IN", "hinglish"])
async def test_sarvam_rest_contracts(language, monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "synthetic-only")
    speech = SarvamSpeech(Settings(provider="sarvam"))
    requests = []

    def handler(request):
        requests.append(request)
        assert request.headers["api-subscription-key"] == "synthetic-only"
        if request.url.path == "/speech-to-text":
            assert b"RIFF" in request.content
            assert b"saaras:v4" in request.content
            assert (b"codemix" in request.content) == (language == "hinglish")
            return httpx.Response(200, json={"transcript": "CV-04 में खराबी है"})
        payload = json.loads(request.content)
        assert payload["language_code"] == ("hi-IN" if language == "hinglish" else language)
        assert payload["speech_sample_rate"] == 24000
        assert payload["model"] == "bulbul:v3"
        return httpx.Response(200, json={"audios": [wav()]})

    await speech.client.aclose()
    speech.client = httpx.AsyncClient(
        base_url="https://api.sarvam.ai",
        headers={"api-subscription-key": "synthetic-only"},
        transport=httpx.MockTransport(handler),
    )
    assert await speech.transcribe(np.ones(512, dtype=np.float32) * 0.1, language)
    pcm, rate = await speech.synthesize("नमस्ते", language)
    assert len(pcm) == 480 and rate == 24000 and len(requests) == 2
    await speech.client.aclose()


async def test_sarvam_errors_no_retry(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "synthetic-only")
    speech = SarvamSpeech(Settings(provider="sarvam"))
    await speech.client.aclose()
    calls = []
    speech.client = httpx.AsyncClient(
        base_url="https://api.sarvam.ai",
        transport=httpx.MockTransport(
            lambda request: (calls.append(request), httpx.Response(429))[1]
        ),
    )
    with pytest.raises(httpx.HTTPStatusError):
        await speech.transcribe(np.zeros(512), "hi-IN")
    assert len(calls) == 1
    await speech.client.aclose()


async def test_hosted_mode_no_local_weights(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "synthetic-only")
    models = Models(
        Settings(
            provider="sarvam", whisper_model="absent", vad_model="absent", piper_model="absent"
        )
    )
    models.load()
    assert models.ready and models.whisper is None and models.piper is None
    assert EnergyVAD().probability(np.zeros(512)) == 0
    assert EnergyVAD().probability(np.ones(512) * 0.2) > 0.6
    await models.speech.client.aclose()
    models.close()


def test_hindi_grounded_speech():
    assert "उपकरण" in question("asset", "hi-IN")
    assert "CV-04" in result_speech(
        "draft_ticket",
        {"draft": {"asset_id": "CV-04", "reported_urgency": "high", "issue": "आवाज"}},
        "hinglish",
    )


@pytest.mark.parametrize("language", ["hi-IN", "hinglish"])
async def test_multilingual_session_retains_confirmation_boundary(store, language):
    from fennvox.engine import Session

    class Speech:
        vad = None

        async def synthesize(self, text, selected_language):
            assert selected_language == language
            assert text  # The evidence-first flow speaks verified results before its question.
            return bytes(320), 24000

    class Decisions:
        async def decide(self, history, usage):
            usage({"input": 21, "output": 7})
            return {"name": "ask", "arguments": {"field": "urgency"}}, {}

    events = []
    session = None

    async def send(event):
        events.append(event)
        if event["type"] == "audio":
            await session.acknowledgment(
                {
                    "type": "played",
                    "response_id": event["response_id"],
                    "chunk_id": event["chunk_id"],
                }
            )

    session = Session(
        Settings(provider="sarvam", model="sarvam-105b"),
        store,
        Speech(),
        Decisions(),
        send,
        language=language,
    )
    await session.start()
    await session.turn(0, text="CV-04 में आवाज आ रही है")
    assert any(
        event["type"] == "turn_metrics" and event["language"] == language for event in events
    )
    assert any(
        event.get("role") == "assistant" and "प्राथमिकता" in event["text"] for event in events
    )
    assert (await store.query("SELECT COUNT(*) AS n FROM tickets"))[0]["n"] == 0
    await session.close()


async def test_invalid_sarvam_audio_rejected(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "synthetic-only")
    speech = SarvamSpeech(Settings(provider="sarvam"))
    await speech.client.aclose()
    speech.client = httpx.AsyncClient(
        base_url="https://api.sarvam.ai",
        transport=httpx.MockTransport(
            lambda _: httpx.Response(200, json={"audios": ["not-base64"]})
        ),
    )
    with pytest.raises(ValueError):
        await speech.synthesize("नमस्ते", "hi-IN")
    await speech.client.aclose()
