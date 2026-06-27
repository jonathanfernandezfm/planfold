# 188 — Pluggable auth provider abstraction (built-in + Clerk email-code)

**Planned at:** current HEAD of branch `advisor/188-auth-provider`
**Priority:** P2 | **Effort:** M | **Depends on:** 187 (Prisma store — merge before this)

> ⚠ Plan 187 (Prisma store) MUST be merged before this one. Both touch `backend/`
> and share the `Store` interface. If 187 lands first the drift check below will
> confirm the `Store` type is stable; if not, the `Store` import in
> `builtin-provider.ts` may need updating.

---

## Problem

`backend/src/routes/auth.ts` hard-codes the email→code flow inline: it calls
`generateLoginCode`, `store.setLoginCode`/`getLoginCode`/`deleteLoginCode`,
`store.upsertUser`, and `signToken` directly inside route handlers. There is no
abstraction boundary — swapping to a managed provider (Clerk, Auth0, WorkOS …)
means rewriting `routes/auth.ts` top-to-bottom and untangling store coupling
from provider logic.

The user wants the option to use Clerk's email-code (OTP) flow so the
auth-infrastructure complexity is delegated to a managed service, but the built-in
flow must remain the default and all existing tests must pass unchanged.

---

## Current state

| File | Relevant lines | Notes |
|---|---|---|
| `backend/src/auth.ts` | 1–101 | HMAC token helpers (`signToken`, `verifyToken`, `generateLoginCode`, `CODE_TTL_MS`) |
| `backend/src/routes/auth.ts` | 1–107 | `createAuthRouter(store)` with POST /request, POST /verify, GET /me, POST /logout — all logic inline |
| `backend/src/store.ts` | 1–81 | `Store` interface + `createMemoryStore()` |
| `backend/src/app.ts` | 1–29 | Wires `app.route("/auth", createAuthRouter(store))` — do NOT change |
| `backend/src/auth.test.ts` | 1–73 | Tests for HMAC helpers — must pass unchanged |
| `backend/src/app.test.ts` | 1–329 | Integration tests for all routes — must pass unchanged |

---

## Ordered implementation steps

### Step 1 — `AuthProvider` interface (`backend/src/auth/provider.ts`)

Define the interface that captures exactly what the routes need:

```ts
export interface AuthProvider {
  requestCode(email: string): Promise<{ ok: boolean; devCode?: string }>;
  verifyCode(email: string, code: string): Promise<{
    ok: boolean;
    token?: string;
    user?: { id: string; email: string };
  }>;
  verifyToken(token: string): Promise<{ id: string; email: string } | null>;
}
```

`requestCode` returns `devCode` only in non-production (built-in) or not at all
(Clerk). `verifyCode` returns a token + user on success. `verifyToken` resolves an
identity from an opaque token string.

### Step 2 — Built-in provider (`backend/src/auth/builtin-provider.ts`)

`createBuiltinAuthProvider(store: Store): AuthProvider`

Moves the existing `routes/auth.ts` logic behind the interface:
- `requestCode`: `generateLoginCode()`, `store.setLoginCode(email, { code, expiresAt: Date.now() + CODE_TTL_MS })`, returns `devCode` when `NODE_ENV !== 'production'`.
- `verifyCode`: `store.getLoginCode(email)` → expiry + equality check → `store.upsertUser(email)` → `store.deleteLoginCode(email)` → `signToken({ sub, email, iat })` → `{ ok: true, token, user }`. Returns `{ ok: false }` on any failure.
- `verifyToken`: calls `verifyToken` from `../auth.js` (HMAC); if payload is null returns null; then `store.findUserByEmail(payload.email)` → returns `{ id, email }` or null.

Reuses `auth.ts` helpers only — no HMAC logic duplication.

### Step 3 — Clerk provider (`backend/src/auth/clerk-provider.ts`)

`createClerkAuthProvider(): AuthProvider`

Implements the same interface against Clerk's backend API for email-code sign-in.
Uses `@clerk/backend` SDK (add to `dependencies` in `backend/package.json`).
Reads `CLERK_SECRET_KEY` from env; throws a clear "Clerk auth provider not
configured: CLERK_SECRET_KEY is not set" error if missing at call time.

Clerk email-code flow:
- `requestCode`: Create a sign-in attempt with `strategy: 'email_code'` via
  `clerkClient.signIns.create({ identifier: email })`, then prepare the first
  factor with `clerkClient.signIns.prepareFirstFactor(signIn.id, { strategy: 'email_code', emailAddressId })`.
  Returns `{ ok: true }` (no `devCode` — Clerk sends the email itself).
- `verifyCode`: `clerkClient.signIns.attemptFirstFactor(signInId, { strategy: 'email_code', code })`.
  On success return `{ ok: true, token: session.id, user: { id: userId, email } }`.
  Returns `{ ok: false }` on any Clerk error.
- `verifyToken`: `clerkClient.sessions.verifyToken(token)` → returns `{ id, email }` from
  the session's user, or null on error.

Guard all calls so that a missing key throws at call time, not at import.
Document the integration notes and any Clerk-specific limitations.

> **STOP condition**: if `@clerk/backend`'s email-code API cannot be implemented
> type-correctly with the installed SDK version, deliver a clearly-marked stub
> that throws "Clerk provider not implemented" and document the gap.

### Step 4 — Provider selector (`backend/src/auth/index.ts`)

```ts
export function selectAuthProvider(store: Store): AuthProvider {
  if (process.env["AUTH_PROVIDER"] === "clerk") {
    return createClerkAuthProvider();
  }
  return createBuiltinAuthProvider(store);
}
```

Exports `AuthProvider` and the two factory functions alongside.

### Step 5 — Refactor `backend/src/routes/auth.ts`

Keep the SAME exported signature `createAuthRouter(store: Store)` and SAME
route paths + response JSON shapes. Replace inline logic with provider calls:

- `POST /request`: validate email → `provider.requestCode(email)` → return `{ ok, devCode? }`
- `POST /verify`: validate body → `provider.verifyCode(email, code)` → return `{ token, user }` or `401 { error: "invalid_code" }`
- `GET /me`: extract Bearer token → `provider.verifyToken(token)` → return `{ user }` or `401 { error: "unauthorized" }`
- `POST /logout`: unchanged (stateless)

`isValidEmail` helper stays in this file.

### Step 6 — `.env.example`

Create `backend/.env.example`:
```
AUTH_PROVIDER=builtin
# AUTH_PROVIDER=clerk

PLANFOLD_TOKEN_SECRET=change-me-in-production

# Required when AUTH_PROVIDER=clerk:
# CLERK_SECRET_KEY=sk_...
```

---

## Tests

### Existing (must pass unchanged)

- `backend/src/auth.test.ts` — HMAC helpers only; unaffected by this change.
- `backend/src/app.test.ts` — integration tests via HTTP; built-in is the default so all pass.

### New: `backend/src/auth/builtin-provider.test.ts`

With an in-memory store:
1. `requestCode` returns `devCode` in non-production (NODE_ENV=test).
2. `requestCode` does NOT return `devCode` in production.
3. `verifyCode` with correct code returns `{ ok: true, token, user }`.
4. `verifyCode` with wrong code returns `{ ok: false }`.
5. `verifyCode` with expired code (past `expiresAt`) returns `{ ok: false }`.
6. `verifyToken` with a valid token resolves `{ id, email }`.
7. `verifyToken` with an invalid token returns `null`.

### New: `backend/src/auth/select.test.ts`

1. Without `AUTH_PROVIDER` set, `selectAuthProvider(store)` returns the built-in provider (assert `requestCode` is a function; optionally assert `devCode` behavior).
2. With `AUTH_PROVIDER=clerk`, `selectAuthProvider(store)` returns the Clerk provider (assert it's a different object; calling `requestCode` without `CLERK_SECRET_KEY` throws "not configured").

---

## Out of scope

- Changing `backend/src/app.ts` (the `app.route` call is untouched).
- Changing `backend/src/store.ts` (Clerk provider does not touch the store).
- Electron `src/` app — backend only.
- Production Clerk webhook/session management beyond email-code sign-in.
- Email delivery infrastructure for the built-in provider.

---

## Verification

```sh
cd backend
pnpm install          # install @clerk/backend
pnpm typecheck        # tsc --noEmit, must pass
pnpm test             # all tests pass (existing + new)
```

---

## Maintenance note

- If Clerk's SDK API changes (e.g. `signIns.create` signature), update `clerk-provider.ts` only.
- If a new provider is needed (Auth0, WorkOS, magic.link), add `<name>-provider.ts`, implement `AuthProvider`, and add a branch in `selectAuthProvider`.
- The `Store` interface (`backend/src/store.ts`) is only coupled to the built-in provider — Clerk and future managed providers do NOT store login codes or users locally.
- Plan 187 (Prisma store) replaces `createMemoryStore()` in `app.ts` — this plan's `createBuiltinAuthProvider(store)` receives whatever store is wired in `app.ts`, so the two plans are composable.
