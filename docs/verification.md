# Verification record

Verification date: 2026-12-27.

## Automated checks

| Check | Result | Scope |
| --- | --- | --- |
| `.venv/bin/pytest -q` | 100 passed | Real SQLite, mocked speech/provider work and in-process WebSocket integration |
| `.venv/bin/ruff check backend scripts` | Passed | Python lint |
| `.venv/bin/ruff format --check backend scripts` | Passed, 36 files | Python formatting |
| `.venv/bin/mypy backend/fennvox` | Passed, 19 source files | Backend type checking |
| `npm --prefix frontend test` | 36 passed | Resampling, framing, call start and end, caller details, translations, machine list files and API errors |
| `npm --prefix frontend run lint` and `typecheck` | Passed | ESLint and strict TypeScript |
| `npm --prefix frontend run build` | Passed | Production build |

A headless Chromium run covered the whole journey with scripted speech and a scripted model: create a company, open its call link, give a name and phone, call, confirm, see the ticket on the public board without the phone number, finish it as admin, import and edit machines, change a link and the helpline number, type in the Text tab, and sign in again by email. It opened every developer view, and with developer mode off confirmed they are gone. It walked through the step-by-step guide, and switched the call page and board between light and dark while checking text contrast outside a live call. It checked for sideways scrolling at 390 and 1280 pixels and for console errors. Real speech recognition was not part of it.

Pytest emitted one upstream Starlette/AnyIO deprecation warning. It did not affect test outcomes.

## Additional inspection

- Candidate repository text files contain no matches for local API credential values or private-key headers. Credential values were not printed.
- `.env`, environment variants, local runtime data, model weights, dependency directories, build output, caches and generated fixtures are ignored.
- No candidate source file exceeds 2 MB.

## Evaluation limits

The scripted evaluator records 4/4 tool-workflow checks using actual tools and temporary SQLite. It does not measure live LLM or audio task success. [evaluation.json](evaluation.json) preserves unverified speech and latency fields as `null`.

Live microphone capture, audible playback, model readiness, provider compatibility, word error rate and acoustic interruption timing still require [live-check.md](live-check.md). Automated tests mock model/provider execution.

Footer logo assets are referenced through a pinned CDN. Network retrieval of those assets was unavailable during verification.
