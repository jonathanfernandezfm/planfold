# Plan 160 — Planfold Backend Service (standalone Hono server)

**Planned against commit e25bc94**

## Goal

Create a standalone Node.js backend service under `backend/` that handles
authentication (magic-link codes), server-controlled feature flags, feedback
intake, and changelog delivery for the Planfold desktop app. It is a sibling
of `landing/` — a completely separate sub-project with its own `package.json`,
`tsconfig.json`, and scripts; it is NOT part of the root Electron build/workspace.

## Why

The app currently stores all config locally (no server). Serving flags
(`/config`), surfacing a changelog (`/changelog`), and collecting feedback
(`/feedback`) need a lightweight backend. Auth (`/auth/*`) seeds future
account-linked features without a heavy auth library or subscription platform.

## Privacy posture (HARD CONSTRAINT — bake into code + README)

Local-first; the service stores only what auth needs:
```
{ id: string, email: string, createdAt: string }
```
and transient login codes (6-digit, 10-minute TTL). It MUST NOT store plan
content, telemetry, usage tracking, or any subscription/billing data. Endpoints
that don't need identity stay anonymous.

## Stack

- Runtime: Node 20, ESM (`"type":"module"`)
- TypeScript 5.5, strict
- HTTP framework: **Hono** (`hono`) served via `@hono/node-server`
- Tests: **vitest** (unit + `app.request(...)` integration without port binding)
- Token signing: Node built-in `crypto` (HMAC-SHA256) — no jwt/auth libraries
- Store: in-memory implementation behind a `Store` interface

## Directory layout

```
backend/
├── package.json          # name "planfold-backend", private, type module
├── tsconfig.json         # strict, ESNext, moduleResolution node16, outDir dist
├── README.md             # what it is, privacy posture, how to run, API contract
└── src/
    ├── server.ts         # boots @hono/node-server on PORT ?? 8787
    ├── app.ts            # builds + exports the Hono app
    ├── store.ts          # Store interface + createMemoryStore()
    ├── auth.ts           # HMAC token helpers, 6-digit code generation
    ├── config-data.ts    # static config defaults (flags, announcement, minVersion)
    ├── changelog-data.ts # static seed changelog entries
    ├── routes/
    │   ├── health.ts
    │   ├── auth.ts
    │   ├── config.ts
    │   ├── feedback.ts
    │   └── changelog.ts
    ├── auth.test.ts      # token round-trip + code generation tests
    └── app.test.ts       # endpoint tests via app.request(...)
```

## HTTP API contract (exact shapes — client plans 161–164 depend on these)

| Method | Path | Auth | Request body | Success | Error |
|--------|------|------|-------------|---------|-------|
| GET | /health | none | — | 200 `{ ok: true, name: "planfold-backend", version: string }` | — |
| POST | /auth/request | none | `{ email: string }` | 200 `{ ok: true, devCode?: string }` | 400 `{ error: "invalid_email" }` |
| POST | /auth/verify | none | `{ email: string, code: string }` | 200 `{ token: string, user: { id, email } }` | 401 `{ error: "invalid_code" }` |
| GET | /auth/me | Bearer token | — | 200 `{ user: { id, email } }` | 401 `{ error: "unauthorized" }` |
| POST | /auth/logout | none | — | 200 `{ ok: true }` | — |
| GET | /config | none | — | 200 `{ flags, announcement, minSupportedVersion }` | — |
| POST | /feedback | none | `{ category, message, contact?, appVersion? }` | 202 `{ ok: true, id: string }` | 400 `{ error: "invalid" }` |
| GET | /changelog | none | — | 200 `{ entries: [...] }` | — |

### Notes
- `devCode` included in `/auth/request` response ONLY when `NODE_ENV !== 'production'`
- Token payload: `{ sub: userId, email, iat }` encoded as base64url `payload.sig`
- Login code: 6 digits, 10-minute TTL keyed by email, consumed on verify
- CORS: permissive (all origins) — the client is a packaged Electron app

## Build order (step-by-step)

1. Write plan doc (`docs/plans/160-backend-service.md`) — this file
2. Create `backend/package.json` — deps + scripts
3. Create `backend/tsconfig.json` — strict ESM config
4. Create `backend/src/store.ts` — Store interface + createMemoryStore()
5. Create `backend/src/auth.ts` — HMAC helpers + code generation
6. Create `backend/src/config-data.ts` — static config defaults
7. Create `backend/src/changelog-data.ts` — static changelog entries
8. Create `backend/src/routes/health.ts`
9. Create `backend/src/routes/auth.ts`
10. Create `backend/src/routes/config.ts`
11. Create `backend/src/routes/feedback.ts`
12. Create `backend/src/routes/changelog.ts`
13. Create `backend/src/app.ts` — mounts all routes
14. Create `backend/src/server.ts` — boots the server
15. Create `backend/src/auth.test.ts` — token round-trip + code tests
16. Create `backend/src/app.test.ts` — endpoint integration tests
17. Create `backend/README.md`
18. Install + verify: `pnpm -C backend install`, then `typecheck`, `test`, `build`
19. Update `docs/plans/README.md` — append row 160, add dependency note
20. Commit + push + open PR

## Verification commands + expected output

```bash
# From repo root (or worktree root)
pnpm -C backend install                          # installs deps
pnpm -C backend typecheck                        # tsc --noEmit, zero errors
pnpm -C backend test                             # vitest run, all tests pass
pnpm -C backend build                            # tsc, outputs to dist/
```

Expected: no type errors, all tests green, `dist/server.js` emitted.

## Scope boundaries

**In scope:**
- Everything under `backend/`
- `docs/plans/160-backend-service.md` (this file)
- `docs/plans/README.md` — one new row + one dependency note paragraph

**OUT of scope:**
- Any change to `src/` (the Electron app)
- Any deployment/CI configuration
- Any database (in-memory only)
- Any email delivery (devCode covers local dev; production email is deferred)
- Any `landing/` changes

## Test plan

`backend/src/auth.test.ts`:
- Token sign + verify round-trips correctly
- Expired tokens are rejected (manipulated `iat`)
- 6-digit code is numeric, always 6 chars
- Wrong code returns null from verify

`backend/src/app.test.ts` (via `app.request(...)`):
- GET /health → 200 with expected shape
- POST /auth/request with valid email → 200, devCode present in test env
- POST /auth/request with bad email → 400
- POST /auth/verify with correct code → 200, returns token + user
- POST /auth/verify with wrong code → 401
- GET /auth/me with valid token → 200
- GET /auth/me with no token → 401
- POST /auth/logout → 200
- GET /config → 200 with flags/announcement/minSupportedVersion
- POST /feedback with valid body → 202 with id
- POST /feedback with bad category → 400
- POST /feedback with empty message → 400
- GET /changelog → 200 with entries array

## STOP conditions

- If `hono` or `@hono/node-server` cannot be installed (network/registry block), STOP and report.
- If `tsc --noEmit` cannot be made clean within scope, STOP and report the exact errors.
- If vitest cannot run (environment incompatibility), STOP and report.
- Do NOT scope-creep into email delivery, database integration, or deployment.

## Client plans that consume this contract (161–164)

Plans 161–164 implement the Electron-side client for this backend:
- 161: Auth flow (request/verify code, store token in safeStorage)
- 162: Config polling (flags + announcement banner)
- 163: Feedback dialog wiring (replace local `feedback.ts` with HTTP POST)
- 164: Changelog viewer (pull from `/changelog` instead of static data)

These plans depend on the exact JSON shapes defined in this document's API
contract table. Do not change endpoint shapes without coordinating with 161–164.
