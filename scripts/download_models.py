"""Download pretrained assets explicitly, recording immutable revisions and file hashes."""

import hashlib
import json
import urllib.request
from pathlib import Path

from huggingface_hub import HfApi, snapshot_download

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / "models"
VOICE_REVISION = "5b44ec7bab7c5822cfec48fbd5aa99db71a823d6"


def download(url: str, target: Path) -> None:
    if target.exists():
        return
    request = urllib.request.Request(url, headers={"User-Agent": "fennvox-model-setup/0.1"})
    temporary = target.with_suffix(target.suffix + ".part")
    with urllib.request.urlopen(request, timeout=120) as response, temporary.open("wb") as out:
        while data := response.read(1024 * 1024):
            out.write(data)
    temporary.replace(target)


def main() -> None:
    MODELS.mkdir(exist_ok=True)
    manifest_path = MODELS / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    revision = (
        manifest.get("whisper_revision") or HfApi().model_info("Systran/faster-whisper-base.en").sha
    )
    snapshot_download(
        "Systran/faster-whisper-base.en",
        revision=revision,
        local_dir=MODELS / "whisper-base.en",
        allow_patterns=["*.json", "*.bin", "*.txt"],
    )
    voice_base = (
        f"https://huggingface.co/rhasspy/piper-voices/resolve/{VOICE_REVISION}"
        "/en/en_US/ljspeech/medium/"
    )
    for name in ("en_US-ljspeech-medium.onnx", "en_US-ljspeech-medium.onnx.json", "MODEL_CARD"):
        download(voice_base + name, MODELS / name)
    vad_url = "https://raw.githubusercontent.com/snakers4/silero-vad/v6.0/src/silero_vad/data/silero_vad.onnx"
    download(vad_url, MODELS / "silero_vad.onnx")
    hashes = {}
    for path in MODELS.rglob("*"):
        if path.is_file() and ".cache" not in path.parts and path != manifest_path:
            with path.open("rb") as model_file:
                hashes[str(path.relative_to(MODELS))] = hashlib.file_digest(
                    model_file, "sha256"
                ).hexdigest()
    manifest_path.write_text(
        json.dumps(
            {
                "whisper_revision": revision,
                "voice_revision": VOICE_REVISION,
                "silero_tag": "v6.0",
                "sha256": hashes,
            },
            indent=2,
        )
        + "\n"
    )
    print("Downloaded pretrained models. Provenance: models/manifest.json")


if __name__ == "__main__":
    main()
