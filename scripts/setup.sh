#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
command -v uv >/dev/null || { echo 'Install uv: https://docs.astral.sh/uv/getting-started/installation/'; exit 1; }
uv venv --python 3.11 --allow-existing .venv
uv pip sync --python .venv/bin/python requirements.lock
uv pip install --python .venv/bin/python -r requirements-voice.lock -r requirements-dev.lock
npm --prefix frontend ci
if [[ ! -f .env ]]; then cp .env.example .env; fi
PYTHONPATH=backend .venv/bin/python scripts/download_models.py
PYTHONPATH=backend .venv/bin/python scripts/generate_fixtures.py
echo 'Setup complete. Add your provider API key to .env, then run ./scripts/dev.sh.'
