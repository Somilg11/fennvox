"""PCM framing and a sample-counted VAD endpoint detector. No wall-clock heuristics."""

import math
import struct
from collections import deque

import numpy as np
from scipy.signal import resample_poly

RATE = 16000
FRAME = 512
HEADER = struct.Struct("<4sII")


def resample(audio: np.ndarray, source: int, target: int = RATE) -> np.ndarray:
    if source not in (16000, 22050, 24000, 44100, 48000) or target <= 0:
        raise ValueError("Unsupported sample rate")
    divisor = math.gcd(source, target)
    return resample_poly(audio, target // divisor, source // divisor).astype(np.float32)


class PCMProtocol:
    def __init__(self) -> None:
        self.sequence = 0

    def decode(self, data: bytes) -> np.ndarray:
        if len(data) != HEADER.size + FRAME * 2:
            raise ValueError("Expected exactly 512 PCM16 samples")
        magic, sequence, rate = HEADER.unpack_from(data)
        if magic != b"FVX1" or rate != RATE or sequence != self.sequence:
            raise ValueError("Invalid magic, sample rate or sequence")
        self.sequence += 1
        return np.frombuffer(data, dtype="<i2", offset=HEADER.size).astype(np.float32) / 32768


class Endpoint:
    def __init__(self, silence_ms: int, pre_roll_ms: int, max_ms: int) -> None:
        self.silence_frames = math.ceil(silence_ms / 32)
        self.max_frames = math.ceil(max_ms / 32)
        self.pre: deque[np.ndarray] = deque(maxlen=math.ceil(pre_roll_ms / 32))
        self.frames: list[np.ndarray] = []
        self.quiet = 0
        self.speech_frames = 0
        self.active = False

    def push(self, frame: np.ndarray, probability: float) -> tuple[bool, np.ndarray | None]:
        started = False
        if not self.active:
            if probability < 0.6:
                self.pre.append(frame)
                return False, None
            self.active = started = True
            self.frames = [*self.pre, frame]
            self.pre.clear()
        else:
            self.frames.append(frame)
        self.speech_frames += int(probability >= 0.4)
        self.quiet = self.quiet + 1 if probability < 0.4 else 0
        if self.quiet >= self.silence_frames or len(self.frames) >= self.max_frames:
            utterance = np.concatenate(self.frames) if self.speech_frames >= 3 else None
            self.frames = []
            self.active = False
            self.quiet = self.speech_frames = 0
            return started, utterance
        return started, None
