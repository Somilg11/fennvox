#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mode="${1:---local}"
if [[ "$mode" != "--local" && "$mode" != "--sarvam" ]]; then echo 'Usage: ./scripts/setup.sh [--sarvam|--local]'; exit 2; fi
command -v uv >/dev/null || { echo 'Install uv: https://docs.astral.sh/uv/getting-started/installation/'; exit 1; }
uv venv --python 3.11 --allow-existing .venv
uv pip sync --python .venv/bin/python requirements.lock
uv pip install --python .venv/bin/python -r requirements-dev.lock
if [[ "$mode" == "--local" ]]; then
  uv pip install --python .venv/bin/python -r requirements-voice.lock
fi
npm --prefix frontend ci
if [[ ! -f .env ]]; then cp .env.example .env; fi
# Provider keys: readable by this account only.
chmod 600 .env
if [[ "$mode" == "--sarvam" ]]; then
  echo 'Sarvam setup complete. Set SARVAM_API_KEY in .env, then run ./scripts/dev.sh --sarvam.'
  exit 0
fi
PYTHONPATH=backend .venv/bin/python scripts/download_models.py
PYTHONPATH=backend .venv/bin/python scripts/generate_fixtures.py
echo 'Setup complete. Add your provider API key to .env, then run ./scripts/dev.sh.'
