# Plan 180 — Backend request logging (console + best-effort file)

Planned against commit `4a30d3b`.

## Problem

The app makes HTTP calls to the Planfold backend service (feedback, changelog,
auth, remote config) via `backendFetch` in `src/main/backend.ts`. When something
goes wrong — a network error, an unexpected status, a slow response — there is no
trace of what the app called or how it responded. Developers have to instrument
by hand or add temporary console.logs, then remove them.

## Chokepoint

All backend HTTP calls funnel through a single function: `backendFetch` in
`src/main/backend.ts`. Adding logging there covers every current and future
backend endpoint automatically, with no per-call instrumentation needed.

## Design

A new module `src/main/backend-log.ts` owns the logging concern:

- **Format**: one line per request — `[backend] METHOD /path STATUS (Nms)`.
  On network error: `[backend] METHOD /path ERR (Nms) <error string>`.
- **Console**: always written via `console.log(line)`.
- **File**: best-effort appended to `planfold-backend.log` in the Electron logs
  directory (`app.getPath('logs')`). The directory is resolved lazily on first
  call via a `require('electron')` wrapped in try/catch, so the module is safe
  to import in unit tests and non-Electron contexts — if the resolve fails,
  file writes are skipped silently. The `appendFile` is fire-and-forget (`.catch(() => {})`);
  it never throws into the caller.
- **Privacy**: request and response bodies are intentionally not logged. Only
  method, path, HTTP status, and duration are captured.

`backendFetch` is modified to:
1. Record `method` and `start = Date.now()` before the fetch.
2. Catch network errors, log them with `status: 'ERR'`, and re-throw the
   original error unchanged — callers still receive the same throw.
3. On a completed response (any status), call `logBackendRequest` with the real
   HTTP status and duration, before the `!res.ok` check. This ensures failed
   status responses (4xx/5xx) are also logged with their actual code.

All existing behavior is preserved: same return value, same `BackendError` on
non-2xx, same headers merge. Logging is purely additive.

## Files changed

| File | Change |
|------|--------|
| `src/main/backend-log.ts` | New — `logBackendRequest` + lazy log-dir resolver |
| `src/main/backend.ts` | Modified — import + instrument `backendFetch` |
| `src/main/backend.test.ts` | New — 8 Vitest tests covering success / 4xx / network error |
| `docs/plans/180-backend-request-logging.md` | This file |
| `docs/plans/README.md` | Status row added |

## Verification

```
pnpm typecheck   # tsc --noEmit — no errors
pnpm test -- src/main/backend.test.ts   # 8 tests, all pass
```

## Maintenance notes

- **New endpoints are covered automatically.** Any code that calls `backendFetch`
  (directly or through a wrapper like `submitFeedback` / `fetchChangelog`) is
  already logged — no per-endpoint instrumentation needed.
- **Bodies are intentionally omitted.** Request bodies may contain user feedback
  text, contact email, or session tokens. Response bodies may contain auth data.
  Only the URL path, method, status, and duration are captured.
- **Log file location.** In a running Electron app the log appears alongside
  `planfold-agent.log` in the OS-standard Electron logs directory
  (`~/Library/Logs/planfold/` on macOS, `%APPDATA%\planfold\logs\` on Windows).
  In development the console output is always visible; the file is a secondary
  artifact for post-hoc investigation.
- **Style match.** `backend-log.ts` follows the same pattern as
  `src/main/agent/log.ts` (same `appendFile` fire-and-forget, same `[prefix]`
  format) so both log files land in the same directory and are easy to
  cross-reference.
