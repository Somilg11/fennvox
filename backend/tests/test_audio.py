import struct

import numpy as np
import pytest
from fennvox.audio import FRAME, HEADER, Endpoint, PCMProtocol, resample
from fennvox.models import VADState


def test_silence_does_not_create_turn():
    detector = Endpoint(160, 64, 1000)
    for _ in range(100):
        assert detector.push(np.zeros(FRAME), 0) == (False, None)
    assert len(detector.pre) == 2


def test_preroll_and_exact_silence_boundary():
    detector = Endpoint(160, 64, 1000)
    detector.push(np.full(FRAME, -2), 0)
    detector.push(np.full(FRAME, -1), 0)
    started, _ = detector.push(np.full(FRAME, 1), 0.8)
    assert started
    for _ in range(2):
        assert detector.push(np.full(FRAME, 2), 0.8)[1] is None
    for _ in range(4):
        assert detector.push(np.zeros(FRAME), 0)[1] is None
    _, utterance = detector.push(np.zeros(FRAME), 0)
    assert utterance is not None
    assert len(utterance) == 10 * FRAME
    assert np.all(utterance[:FRAME] == -2)
    assert np.all(utterance[FRAME : 2 * FRAME] == -1)
    assert not detector.active


def test_maximum_duration_caps_memory():
    detector = Endpoint(640, 64, 96)
    detector.push(np.ones(FRAME), 0.9)
    detector.push(np.ones(FRAME), 0.9)
    _, result = detector.push(np.ones(FRAME), 0.9)
    assert result is not None and len(result) == 3 * FRAME
    assert detector.frames == []


def test_short_noise_is_rejected():
    detector = Endpoint(160, 64, 1000)
    detector.push(np.ones(FRAME), 0.9)
    for _ in range(5):
        assert detector.push(np.zeros(FRAME), 0)[1] is None
    assert not detector.active


@pytest.mark.parametrize("rate", [16000, 22050, 24000, 44100, 48000])
def test_resampling_preserves_duration_and_tone(rate):
    audio = np.sin(2 * np.pi * 440 * np.arange(rate) / rate).astype(np.float32)
    result = resample(audio, rate)
    assert result.shape == (16000,)
    peak = np.argmax(np.abs(np.fft.rfft(result)))
    assert peak == 440
    assert np.isclose(np.sqrt(np.mean(result**2)), 2**-0.5, atol=0.005)


def test_downsampling_rejects_aliasing():
    audio = np.sin(2 * np.pi * 12000 * np.arange(48000) / 48000)
    result = resample(audio, 48000)
    assert np.sqrt(np.mean(result[100:-100] ** 2)) < 0.01


def test_protocol_rejects_skips_replays_rate_and_size():
    protocol = PCMProtocol()
    frame = np.full(FRAME, 16384, dtype="<i2").tobytes()
    assert np.allclose(protocol.decode(HEADER.pack(b"FVX1", 0, 16000) + frame), 0.5)
    for magic, sequence, rate in [
        (b"FVX1", 0, 16000),
        (b"FVX1", 2, 16000),
        (b"FVX1", 1, 48000),
        (b"BAD!", 1, 16000),
    ]:
        with pytest.raises(ValueError):
            protocol.decode(struct.pack("<4sII", magic, sequence, rate) + frame)
    with pytest.raises(ValueError):
        protocol.decode(b"x" * 9000)
    assert protocol.sequence == 1


def test_vad_recurrent_state_is_per_session():
    class Inference:
        def run(self, _, values):
            return np.array([[0.8]]), values["state"] + 1

    a, b = VADState(Inference()), VADState(Inference())
    a.probability(np.ones(FRAME, dtype=np.float32))
    assert np.all(a.state == 1)
    assert np.all(b.state == 0)
    assert np.all(b.context == 0)
