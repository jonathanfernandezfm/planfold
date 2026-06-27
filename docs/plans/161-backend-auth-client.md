# Plan 161 — Backend auth client + Account sign-in

**Planned against commit e25bc94**

## Goal

Wire the Planfold desktop app to the planfold backend service's auth endpoints. Email + one-time-code sign-in flow. The session token is stored encrypted (main-process only via `secrets.ts`); the renderer only ever sees `{email}` or boolean flags.

## Why

Planfold needs user accounts for future sync, collaboration, and cloud features. This plan adds the minimal auth plumbing: request a code, verify it, persist the session, expose status over IPC, and surface a sign-in UI in Settings → Account.

## Backend contract (target)

Base URL: `process.env.PLANFOLD_BACKEND_URL ?? 'http://localhost:8787'`

| Method | Path | Body | Response |
|--------|------|------|----------|
| POST | `/auth/request` | `{email}` | `{ ok: true, devCode?: string }` |
| POST | `/auth/verify` | `{email, code}` | `{ token: string, user: {id, email} }` or 401 `{error:"invalid_code"}` |
| GET | `/auth/me` | — (Bearer token) | `{ user: {id, email} }` or 401 |
| POST | `/auth/logout` | — (Bearer token) | `{ ok: true }` |

No live server is needed — all integration points use mocked fetch in tests.

## Current state (excerpts, as of e25bc94)

- `src/main/secrets.ts`: exports `setSecret`, `getSecret`, `hasSecret`, `deleteSecret`. `getSecret` is main-process only.
- `src/main/config.ts`: `ConfigShape = { vaultDir?: string }`, `readVaultDir`/`writeVaultDir` use a JSON file at `app.getPath('userData')/planfold.json`.
- `src/shared/ipc.ts`: `PlanfoldApi` interface + `IPC` const map. Last entry: `listBranches`.
- `src/preload/index.ts`: mirrors `PlanfoldApi` via `ipcRenderer.invoke`. Last entry: `listBranches`.
- `src/main/index.ts`: `registerIpc()` registers all handlers. Last handler before `backendStatus`: `IPC.listBranches`.
- `src/renderer/src/components/settings/SettingsView.tsx`: `AccountSection` shows a local profile (name / email / color). No backend auth yet.
- `src/main/ipc.test.ts`: characterization test file — mocks `electron` via `vi.mock`, uses a `handlers` Map and `invoke()` helper. Tests for `secrets:*` IPC exist inline (via `setApiKey`/`hasApiKey`/`deleteApiKey` channels).

## Ordered implementation steps

### 1. `src/main/backend.ts` — HTTP helper

New file. Exports:
- `backendBaseUrl(): string` — `process.env.PLANFOLD_BACKEND_URL ?? 'http://localhost:8787'`
- `BackendError extends Error` — carries `status: number`
- `backendFetch<T>(path, init?): Promise<T>` — calls `fetch(backendBaseUrl() + path, init)`, parses JSON, throws `BackendError` on non-OK

### 2. `src/main/config.ts` — extend with authEmail

Add `authEmail?: string` to `ConfigShape`. Add:
- `readAuthEmail(configPath): Promise<string | null>`
- `writeAuthEmail(configPath, email): Promise<void>`
- `clearAuthEmail(configPath): Promise<void>`

### 3. `src/main/auth.ts` — auth functions

New file. Imports `backendFetch` from `./backend`, `setSecret`/`getSecret`/`deleteSecret` from `./secrets`, and config funcs from `./config`. Functions:
- `requestCode(email, configPath): Promise<{devCode?: string}>` — POST /auth/request
- `verifyCode(email, code, configPath): Promise<{ok: boolean; email?: string}>` — POST /auth/verify; on success store token + email
- `currentUser(configPath): Promise<{email: string} | null>` — GET /auth/me with Bearer token
- `signOut(configPath): Promise<void>` — POST /auth/logout best-effort, delete token + clear email
- `authStatus(configPath): Promise<{signedIn: boolean; email: string | null}>` — token exists → call currentUser

### 4. `src/shared/ipc.ts` — add auth channels (APPEND at end)

Add to `PlanfoldApi` interface:
```ts
requestAuthCode(email: string): Promise<{ ok: boolean; devCode?: string }>
verifyAuthCode(email: string, code: string): Promise<{ ok: boolean; email?: string }>
getAuthUser(): Promise<{ email: string } | null>
authLogout(): Promise<void>
authStatus(): Promise<{ signedIn: boolean; email: string | null }>
```

Add to `IPC` const map:
```ts
requestAuthCode: 'auth:request',
verifyAuthCode: 'auth:verify',
getAuthUser: 'auth:me',
authLogout: 'auth:logout',
authStatus: 'auth:status',
```

### 5. `src/preload/index.ts` — wire auth channels (APPEND at end)

```ts
requestAuthCode: (email) => ipcRenderer.invoke(IPC.requestAuthCode, email),
verifyAuthCode: (email, code) => ipcRenderer.invoke(IPC.verifyAuthCode, email, code),
getAuthUser: () => ipcRenderer.invoke(IPC.getAuthUser),
authLogout: () => ipcRenderer.invoke(IPC.authLogout),
authStatus: () => ipcRenderer.invoke(IPC.authStatus),
```

### 6. `src/main/index.ts` — register IPC handlers (APPEND at end of registerIpc)

Import `requestCode`, `verifyCode`, `currentUser`, `signOut`, `authStatus` from `./auth`.

```ts
ipcMain.handle(IPC.requestAuthCode, (_event, email: string) => requestCode(email, configPath()))
ipcMain.handle(IPC.verifyAuthCode, (_event, email: string, code: string) => verifyCode(email, code, configPath()))
ipcMain.handle(IPC.getAuthUser, () => currentUser(configPath()))
ipcMain.handle(IPC.authLogout, () => signOut(configPath()))
ipcMain.handle(IPC.authStatus, () => authStatus(configPath()))
```

### 7. Renderer — `AccountSection` in `SettingsView.tsx`

Replace the existing local-profile-only `AccountSection` with a combined section:
- Top: backend sign-in card (email input → "Send code" → code input → "Verify" → signed-in state with email + "Sign out")
- Below: existing local profile (name / color / avatar) preserved unchanged

The dev code from `requestAuthCode` prefills the code input when present.

### 8. Tests

- `src/main/auth.test.ts`: unit tests with `vi.stubGlobal('fetch', ...)` and mocked `./secrets` + `./config` + `./backend`.
- `src/main/ipc.test.ts`: extend (add a describe block at the bottom) asserting new channels are registered.

## Verification commands

```
pnpm typecheck   # expect: no errors
pnpm test        # expect: all tests pass
pnpm build       # expect: build succeeds
```

## In scope

- `src/main/backend.ts`, `src/main/auth.ts`, `src/main/config.ts` (authEmail only)
- `src/shared/ipc.ts`, `src/preload/index.ts`, `src/main/index.ts` (appended entries only)
- `src/renderer/src/components/settings/SettingsView.tsx` (AccountSection)
- `src/main/auth.test.ts` (new)
- IPC characterization test extension in `src/main/ipc.test.ts`

## Out of scope

- Subscription/billing data
- A live backend server
- Any UI outside the Account settings section
- Token exposure to renderer
- Sibling plans 162–164 (additive IPC entries; expect trivial merges)

## STOP conditions

1. TypeScript errors that cannot be fixed within these files — stop and report.
2. Test failures not caused by mocking gaps or environmental issues — stop and report.
3. Build failure — stop and report with full output.

## Overlaps / dependencies

- Consumes Plan 160's backend contract (implemented against it; no live server needed).
- Additive IPC entries: appending to `PlanfoldApi`/`IPC`/`preload` means trivial merge conflicts with sibling plans 162–164 that also append.
- Does not modify any plan-format, vault, agent, or runner code.
