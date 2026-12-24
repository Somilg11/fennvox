# Verification record

Verification date: 2026-12-24.

## Automated checks

| Check | Result | Scope |
| --- | --- | --- |
| `.venv/bin/pytest -q` | 44 passed | Real SQLite, mocked speech/provider work and in-process WebSocket integration |
| `.venv/bin/ruff check backend scripts` | Passed | Python lint |
| `.venv/bin/ruff format --check backend scripts` | Passed, 22 files | Python formatting |
| Mypy against the project Python environment | Passed, 11 source files | Backend type checking |
| `npm --prefix frontend test` | 16 passed | Worklet resampling, framing, playback cancellation, orb geometry and API recovery |
| `npm --prefix frontend run lint` | Passed | Frontend ESLint |
| `npm --prefix frontend run build` | Passed | Strict TypeScript, webpack production compilation and static prerendering |

Mypy was run from a separate checker environment with `--python-executable .venv/bin/python`. A normal development installation includes Mypy through `requirements-dev.lock` and can use `scripts/check.sh`.

Pytest emitted one upstream Starlette/AnyIO deprecation warning. It did not affect test outcomes.

## Additional inspection

- Candidate repository text files contain no matches for local API credential values or private-key headers. Credential values were not printed.
- `.env`, environment variants, local runtime data, model weights, dependency directories, build output, caches and generated fixtures are ignored.
- No candidate source file exceeds 2 MB.
- Landing fixtures contain nonempty sample sessions, turns and tool activity. Daily and provider token totals sum correctly. Fixtures are labeled illustrative and are not persisted.
- Generated landing markup distinguishes interactive engine previews from inert metrics previews and has unique component IDs.

## Evaluation limits

The scripted evaluator records 4/4 tool-workflow checks using actual tools and temporary SQLite. It does not measure live LLM or audio task success. [evaluation.json](evaluation.json) preserves unverified speech and latency fields as `null`.

Live microphone capture, audible playback, model readiness, provider compatibility, word error rate and acoustic interruption timing still require [live-check.md](live-check.md). Automated tests mock model/provider execution. Browser visual and animation behavior have not been independently verified in the execution environment.

Footer logo assets are referenced through a pinned CDN. Network retrieval of those assets was unavailable during verification.
