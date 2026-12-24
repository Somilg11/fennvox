"""Generate labeled synthetic 16 kHz WAV fixtures with Piper. No recordings of people."""

import json
import wave
from pathlib import Path

import numpy as np
from fennvox.audio import resample
from fennvox.config import Settings
from piper import PiperVoice

root = Path(__file__).resolve().parents[1]


def main() -> None:
    voice = PiperVoice.load(Settings().piper_model)
    output = root / "fixtures/generated"
    output.mkdir(exist_ok=True)
    for case in json.loads((root / "fixtures/manifest.json").read_text())["cases"]:
        if case["text"]:
            pcm = b"".join(chunk.audio_int16_bytes for chunk in voice.synthesize(case["text"]))
            audio = resample(
                np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768, voice.config.sample_rate
            )
            # Controlled silence makes VAD endpoints reproducible without changing the label.
            audio = np.concatenate([np.zeros(4800), audio, np.zeros(16000)])
        else:
            audio = np.zeros(int(case["duration_seconds"] * 16000))
        with wave.open(str(output / f"{case['id']}.wav"), "wb") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(16000)
            wav.writeframes((np.clip(audio, -1, 1) * 32767).astype("<i2").tobytes())
    (output / "provenance.json").write_text(
        json.dumps(
            {
                "source": "Piper synthetic speech",
                "voice": Settings().piper_model,
                "labels": "../manifest.json",
                "contains_real_microphone_audio": False,
            },
            indent=2,
        )
        + "\n"
    )
    print(f"Generated fixtures at {output}")


if __name__ == "__main__":
    main()
