"""Inspect local readiness without printing credentials. Optionally call the selected provider."""

import argparse
import asyncio
import importlib.util
import json
from pathlib import Path

from fennvox.config import Settings
from fennvox.provider import Provider


def inspect(settings: Settings) -> dict:
    if settings.provider == "sarvam":
        return {
            "provider": settings.provider,
            "model": settings.model,
            "selected_key_present": bool(settings.api_key()),
            "speech_backend": "sarvam",
            "local_weights_required": False,
            "ready_for_model_warmup": bool(settings.api_key()),
            "scope": "Configuration only; does not verify credentials or network access",
        }
    modules = {
        name: importlib.util.find_spec(name) is not None
        for name in ("faster_whisper", "onnxruntime", "piper")
    }
    paths = {
        "Whisper weights": settings.whisper_model,
        "Silero VAD": settings.vad_model,
        "Piper voice": settings.piper_model,
        "Piper configuration": settings.piper_model + ".json",
    }
    artifacts = {
        name: {"path": path, "present": Path(path).exists()} for name, path in paths.items()
    }
    return {
        "provider": settings.provider,
        "model": settings.model,
        "selected_key_present": bool(settings.api_key()),
        "dependencies": modules,
        "artifacts": artifacts,
        "ready_for_model_warmup": all(modules.values())
        and all(value["present"] for value in artifacts.values()),
    }


async def check_provider(settings: Settings) -> dict:
    provider = Provider(settings)
    try:
        if not provider.configured:
            return {"status": "blocked", "reason": "Selected provider has no configured key"}
        call, _ = await provider.decide(
            [{"role": "user", "content": "The forklift needs attention."}], lambda _: None
        )
        return {
            "status": "passed",
            "tool": call["name"],
            "arguments": call["arguments"],
            "scope": "One live streaming tool decision, not a complete voice session",
        }
    except Exception as exc:
        return {
            "status": "blocked",
            "error_type": type(exc).__name__,
            "http_status": getattr(exc, "status_code", None),
            "cause_type": type(exc.__cause__).__name__ if exc.__cause__ else None,
            "scope": "No key validity claim is possible without an HTTP response",
        }
    finally:
        await provider.client.close()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--check-provider",
        action="store_true",
        help="Send one synthetic test request using the selected key",
    )
    args = parser.parse_args()
    settings = Settings()
    report = inspect(settings)
    if args.check_provider:
        report["live_provider"] = asyncio.run(check_provider(settings))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
