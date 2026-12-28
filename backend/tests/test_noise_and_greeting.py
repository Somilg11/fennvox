"""A call from a loud hall: the worker hears that it is connected, and is heard over machines."""

import asyncio
import struct

import httpx
import numpy as np
import pytest
from fennvox import engine
from fennvox.audio import Endpoint
from fennvox.config import Settings
from fennvox.sarvam import EnergyVAD, SarvamSpeech
from fennvox.tools import spoken_terms
from test_engine import drain

RATE = 16000


def voice(seconds):
    """Harmonics with a moving pitch and syllables: enough like speech for a detector."""
    t = np.arange(int(seconds * RATE)) / RATE
    phase = 2 * np.pi * np.cumsum(140 + 30 * np.sin(2 * np.pi * 0.7 * t)) / RATE
    tone = sum(np.sin(phase * n) / n for n in range(1, 24))
    sound = tone * (0.55 + 0.45 * np.sin(2 * np.pi * 4 * t))
    return sound / np.sqrt(np.mean(sound**2)) * 0.08


def background(kind, samples):
    rng = np.random.default_rng(3)
    t = np.arange(samples) / RATE
    if kind == "bangs":
        sound = 0.3 * rng.normal(size=samples) + 3 * rng.normal(size=samples) * np.exp(
            -(t % 1) * 40
        )
    else:
        sound = rng.normal(size=samples) + np.sin(2 * np.pi * 100 * t)
    return sound / np.sqrt(np.mean(sound**2)) * 0.08 * 10 ** (-10 / 20)


@pytest.mark.parametrize("kind", ["fan", "bangs"])
def test_speech_is_found_between_machines(kind):
    said = voice(2.5)
    audio = np.concatenate([np.zeros(3 * RATE), said, np.zeros(5 * RATE)])
    audio = (audio + background(kind, len(audio))).astype(np.float32)
    settings = Settings()
    endpoint, vad = Endpoint(1000, settings.pre_roll_ms, 20000), EnergyVAD()
    pieces = []
    for at in range(0, len(audio) - 511, 512):
        frame = audio[at : at + 512]
        _, piece = endpoint.push(frame, vad.probability(frame))
        if piece is not None:
            end = (at + 512) / RATE
            pieces.append((end - len(piece) / RATE, end))
    assert len(pieces) == 1, pieces
    begin, end = pieces[0]
    assert begin <= 3.1 and 5.4 <= end <= 7.5


def test_a_steady_machine_alone_is_not_speech():
    audio = background("fan", 20 * RATE).astype(np.float32)
    vad = EnergyVAD()
    assert not any(vad.probability(audio[i : i + 512]) for i in range(0, len(audio) - 511, 512))


async def test_greeting_is_spoken_once_synthesized_and_survives_noise(factory, models, monkeypatch):
    monkeypatch.setattr(engine, "greeting_sounds", {})
    made = []

    async def synthesize(text):
        made.append(text)
        return bytes(320), 16000

    models.synthesize = synthesize
    for _ in range(2):
        result = factory()
        session = result.session
        await session.start()
        await session.greet()
        for number in range(2):  # A clank while the greeting plays.
            loud = np.full(512, 8000, dtype="<i2").tobytes()
            await session.audio(struct.pack("<4sII", b"FVX1", number, 16000) + loud)
            await asyncio.sleep(0)
        await drain(result)
        kinds = [event["type"] for event in result.events]
        assert "audio" in kinds and "clear" not in kinds
        assert result.events[-1] == {**result.events[-1], "type": "state", "state": "listening"}
        await session.close()
    assert len(made) == 1


async def test_a_failed_greeting_does_not_end_the_call(factory, models, monkeypatch):
    monkeypatch.setattr(engine, "greeting_sounds", {})

    async def broken(_):
        raise httpx.ConnectError("down")

    models.synthesize = broken
    result = factory()
    await result.session.start()
    await result.session.greet()
    await drain(result)
    assert result.session.state == "listening"
    assert not any(event["type"] == "error" for event in result.events)
    await result.session.close()


async def test_machine_names_are_sent_to_speech_recognition(store, monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "synthetic-only")
    terms = spoken_terms(await store.machines())
    assert "Conveyor 04" in terms and "CV-04" in terms
    speech = SarvamSpeech(Settings(provider="sarvam"))
    await speech.client.aclose()
    bodies = []
    speech.client = httpx.AsyncClient(
        base_url="https://api.sarvam.ai",
        transport=httpx.MockTransport(
            lambda request: (
                bodies.append(request.content),
                httpx.Response(200, json={"transcript": "ok"}),
            )[1]
        ),
    )
    await speech.transcribe(
        np.zeros(512), "hi-IN", ["बड़ी बेल्ट"] + [f"Machine {n}" for n in range(60)]
    )
    await speech.transcribe(np.zeros(512), "hi-IN")
    assert "बड़ी बेल्ट".encode() in bodies[0] and b"Machine 48" in bodies[0]
    assert b"Machine 49" not in bodies[0]
    assert b"keyterms" not in bodies[1]
    await speech.client.aclose()
