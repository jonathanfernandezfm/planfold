# Plan 187 — Prisma + SQLite persistence for the backend Store

**Priority:** P2  
**Effort:** M  
**Depends on:** 160 (backend service, shipped)  
**Note:** Plan 188 (auth provider) should be merged **after** this plan.

---

## Problem

`backend/src/store.ts` exports `createMemoryStore()` which keeps all users,
login codes, and feedback entries in in-process JavaScript Maps/arrays. Every
server restart loses all data. Production deployments require a real database.

---

## Current state

| File | Relevant lines |
|------|---------------|
| `backend/src/store.ts` | `Store` interface (L29–41), `User`/`LoginCode`/`FeedbackEntry` types (L9–27), `createMemoryStore` (L43–81) |
| `backend/src/app.ts` | top-level `const store = createMemoryStore()` (L10), wires routes (L25–28) |
| `backend/src/server.ts` | `import { app }` from `./app.js` and calls `serve` (L1–8) |
| `backend/package.json` | no Prisma deps, scripts: `dev/start/build/typecheck/test` |

---

## Ordered steps

1. **Add Prisma deps** — `prisma` (devDep) and `@prisma/client` (runtime dep) in
   `backend/package.json`; add scripts `prisma:generate` and `prisma:migrate`.

2. **Create `backend/prisma/schema.prisma`** — SQLite datasource using
   `env("DATABASE_URL")`, `generator client { provider = "prisma-client-js" }`.
   Three models: `User`, `LoginCode` (email as `@id`, `expiresAt BigInt`),
   `Feedback`.

3. **Create `backend/src/prisma-store.ts`** — export `createPrismaStore(client:
   PrismaClientLike): Store`. Define minimal structural `PrismaClientLike`
   interface covering only the Prisma model delegates used (so tests can stub
   without a real DB). Map Store ↔ Prisma rows (BigInt↔number for `expiresAt`,
   ISO string for `createdAt`).

4. **Refactor `backend/src/app.ts`** — export `createApp(store: Store)` function,
   keep `export const app = createApp(createMemoryStore())` for test
   backward-compatibility.

5. **Refactor `backend/src/server.ts`** — if `DATABASE_URL` env var is set,
   instantiate `PrismaClient` and use `createPrismaStore`; otherwise fall back to
   the in-memory app.

6. **Add `backend/.env.example`** with `DATABASE_URL="file:./dev.db"`. Update
   `backend/.gitignore` to ignore `dev.db`, `*.db`, and `prisma/migrations/` but
   NOT `schema.prisma`.

---

## In scope

- Prisma + SQLite persistence for the three store entities.
- Structural `PrismaClientLike` interface for stubbed unit tests.
- `createPrismaStore` unit tests (`prisma-store.test.ts`) using in-memory stubs.
- Refactoring `app.ts` to `createApp(store)` for injectable store.
- Environment-driven store selection in `server.ts`.

## Out of scope

- Connection pooling / PgBouncer / other databases (SQLite only for now).
- Prisma migrations in CI (deferred).
- Auth provider changes (Plan 188, must land after this plan).
- Any changes to `src/` (the Electron app).

---

## Verification

```
cd backend
pnpm install
pnpm prisma:generate
pnpm typecheck   # must pass with zero errors
pnpm test        # must pass: app.test.ts + auth.test.ts + prisma-store.test.ts
```

`pnpm prisma:generate` must run before `typecheck` because `@prisma/client` types
are generated code (not checked into the repo).

---

## Test plan

`backend/src/prisma-store.test.ts` (vitest, no real DB):

- Stub `PrismaClientLike` using plain JS objects whose methods read/write Maps.
- `upsertUser` is idempotent per email and assigns a UUID `id`.
- `findUserByEmail` returns `null` when absent.
- `setLoginCode` / `getLoginCode` / `deleteLoginCode` round-trip; BigInt↔number
  conversion is verified.
- `saveFeedback` records the entry (can be verified by a stub call counter or
  by reading the stub's internal array).

Existing `app.test.ts` and `auth.test.ts` remain unchanged (they build their own
app via `createMemoryStore()`).

---

## Maintenance note

- `DATABASE_URL` defaults to `file:./dev.db` (see `.env.example`). For
  production, point at an absolute path or a network SQLite proxy.
- `pnpm prisma:migrate` runs Prisma Migrate in dev. In production, use
  `prisma migrate deploy` in the deploy pipeline before starting the server.
- Plan 188 (auth provider) depends on the `User` table created here; merge this
  plan first.
