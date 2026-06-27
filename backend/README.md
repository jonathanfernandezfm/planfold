# planfold-backend

Standalone Node.js backend service for the Planfold desktop app. Handles
authentication (magic-link codes), server-controlled feature flags, feedback
intake, and changelog delivery.

This is a sibling of `landing/` — a completely separate sub-project with its own
`package.json` and build pipeline. It is NOT part of the Electron app's build.

## Privacy posture

**Local-first.** This service stores only what authentication requires:

```
{ id: string, email: string, createdAt: string }
```

plus transient 6-digit login codes (10-minute TTL, consumed on first use).

It does **NOT** store plan content, telemetry, usage tracking, subscription data,
billing information, or any other private data. Endpoints that don't require
identity stay fully anonymous.

## Getting started

```bash
# Install dependencies (from repo root)
pnpm -C backend install

# Run in development mode (with file watching)
pnpm -C backend dev

# Type-check without emitting
pnpm -C backend typecheck

# Run tests
pnpm -C backend test

# Build for production (output → backend/dist/)
pnpm -C backend build

# Run the built server
pnpm -C backend start
```

Default port: **8787**. Override with the `PORT` environment variable.

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `PORT` | No | HTTP port (default: 8787) |
| `PLANFOLD_TOKEN_SECRET` | **Yes in production** | HMAC-SHA256 signing secret for auth tokens. Must be a strong random value. A dev-only fallback is used when unset — never use the fallback in production. |
| `NODE_ENV` | No | Set to `production` to hide `devCode` from `/auth/request` responses |

## HTTP API

### GET /health

Health check.

**Response 200:**
```json
{ "ok": true, "name": "planfold-backend", "version": "0.1.0" }
```

---

### POST /auth/request

Begin magic-link sign-in. Generates a 6-digit code with a 10-minute TTL.
In non-production environments the code is returned as `devCode` so the desktop
client can complete sign-in without real email infrastructure.

**Body:** `{ "email": "user@example.com" }`

**Response 200:**
```json
{ "ok": true, "devCode": "123456" }   // devCode absent in production
```

**Response 400:** `{ "error": "invalid_email" }`

---

### POST /auth/verify

Verify the 6-digit code. On success: upsert the user, consume the code, return
a signed token.

**Body:** `{ "email": "user@example.com", "code": "123456" }`

**Response 200:**
```json
{
  "token": "<signed-token>",
  "user": { "id": "uuid", "email": "user@example.com" }
}
```

**Response 401:** `{ "error": "invalid_code" }` (missing / expired / wrong code)

---

### GET /auth/me

Return the authenticated user's identity.

**Header:** `Authorization: Bearer <token>`

**Response 200:**
```json
{ "user": { "id": "uuid", "email": "user@example.com" } }
```

**Response 401:** `{ "error": "unauthorized" }`

---

### POST /auth/logout

Stateless — the client drops the token; nothing to do server-side.

**Response 200:** `{ "ok": true }`

---

### GET /config

Server-controlled feature flags, optional announcement banner, and minimum
supported version. No auth required.

**Response 200:**
```json
{
  "flags": { "feedbackEnabled": true, "changelogEnabled": true },
  "announcement": null,
  "minSupportedVersion": null
}
```

`announcement` shape when set:
```json
{
  "id": "string",
  "title": "string",
  "body": "string",
  "level": "info" | "warn"
}
```

---

### POST /feedback

Submit feedback. No auth required.

**Body:**
```json
{
  "category": "bug" | "idea" | "other",
  "message": "string (1–5000 chars)",
  "contact": "optional string",
  "appVersion": "optional string"
}
```

**Response 202:** `{ "ok": true, "id": "uuid" }`

**Response 400:** `{ "error": "invalid" }` (bad category / empty/over-limit message)

---

### GET /changelog

List of release changelog entries.

**Response 200:**
```json
{
  "entries": [
    {
      "version": "0.9.0",
      "date": "2026-06-27",
      "title": "Optional title",
      "notes": ["Note one", "Note two"]
    }
  ]
}
```

---

## Token format

Tokens are `base64url(payload).base64url(HMAC-SHA256(payload))` where payload is
a JSON object `{ sub: userId, email, iat: secondsSinceEpoch }`. No JWT library —
Node built-in `crypto` only.

## Deployment target

Deployment target is deferred. The service is designed to run on any Node 20+
host. Set `PLANFOLD_TOKEN_SECRET` and `PORT`, then run `pnpm -C backend start`.
