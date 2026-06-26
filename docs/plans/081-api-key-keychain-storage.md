# Plan 081: Store API keys encrypted via Electron `safeStorage` (main-process only)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving on. If
> anything in "STOP conditions" occurs, stop and report — do not improvise.
> When done, update the status row for this plan in `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat c49af80..HEAD -- src/main/index.ts src/preload/index.ts src/shared/ipc.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED (security boundary — keys must never reach the renderer)
- **Depends on**: none (can land in parallel with Plan 080)
- **Category**: security / migration
- **Planned at**: commit `c49af80`, 2026-06-26

## Why this matters

The Anthropic API backend (Plan 082) needs an API key. The spike
`docs/specs/2026-06-25-multi-backend-agent-design.md` (§5, Q2) makes this a
**hard requirement, not an open question**: keys live in OS-encrypted storage,
read only in the main process, and **never** cross IPC to the renderer.
`localStorage` / `useSettings` / `planfold.json` are explicitly forbidden. The
window is created with `contextIsolation: true` and `nodeIntegration: false`
(`src/main/index.ts:47-51`), so the renderer cannot read main-process memory —
but it must also never be *handed* a key over IPC. This plan adds the encrypted
store and a minimal IPC surface (`set` / `has` / `delete`, never `get`) so the
key stays main-side. Building it as its own plan keeps the security-sensitive
code small and independently reviewable.

## Current state

- `src/main/index.ts:1` imports from `electron`:
  `import { app, BrowserWindow, ipcMain, dialog } from 'electron'`.
  `safeStorage` is **not** yet imported (verified: no `safeStorage`/`keytar`
  usage anywhere in `src/main`).
- `src/main/index.ts:29-31` — the config-file path pattern to copy:
  ```ts
  function configPath(): string {
    return join(app.getPath('userData'), 'planfold.json')
  }
  ```
- `src/main/config.ts` — existing example of reading/writing a JSON file in
  `userData` (`readVaultDir`/`writeVaultDir`). Match its `fs/promises` style.
- `src/shared/ipc.ts:12-32` — `PlanfoldApi` interface (every method the renderer
  can call) and `IPC` channel-name map (lines 34-54). New channels go in both.
- `src/preload/index.ts:6-30` — the `api: PlanfoldApi` object bridged to the
  renderer via `contextBridge`. New methods go here too.

**Electron version**: `^31.0.0` (`package.json`). `safeStorage` is available
cross-platform in Electron 31. On Linux `safeStorage.isEncryptionAvailable()`
can be `false` if no keyring backend is present — the store must handle that
(see step 2).

**Repo conventions:** main-process modules use `fs/promises` (`import { promises
as fs } from 'fs'` — see `src/main/vault.ts`/`config.ts`). Co-located Vitest
tests. IPC handler bodies are `async` arrow functions registered in
`registerIpc()`.

## Commands you will need

| Purpose   | Command                                       | Expected            |
| --------- | --------------------------------------------- | ------------------- |
| Typecheck | `npm run typecheck`                           | exit 0              |
| Tests     | `npm test`                                    | all pass            |
| One file  | `npx vitest run src/main/secrets.test.ts`     | new tests pass      |
| Build     | `npm run build`                               | exit 0              |

Repo root `E:\development\projects\planfold`; npm only.

## Scope

**In scope** (modify/create only these):

- `src/main/secrets.ts` (create) — the encrypted store
- `src/main/secrets.test.ts` (create)
- `src/main/index.ts` (add 3 IPC handlers + `safeStorage` import)
- `src/shared/ipc.ts` (add 3 channel names + 3 `PlanfoldApi` methods)
- `src/preload/index.ts` (bridge the 3 methods)

**Out of scope** (do NOT touch):

- The renderer UI for entering the key — that is Plan 083.
- Any backend implementation — Plan 082 calls `getApiKey()` from `secrets.ts`
  in the **main process**; it is added there, not here.
- `src/main/config.ts` and `planfold.json` — keys must NOT go in the plaintext
  config file.

## Git workflow

- Branch: `advisor/081-api-key-keychain`.
- Conventional commits, e.g. `feat(secrets): encrypted API-key storage via safeStorage`.
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Decide the storage shape

Keys are stored in a single JSON file `secrets.json` in `app.getPath('userData')`,
mapping an account id (e.g. `'anthropic'`) to a **base64 of the `safeStorage`
ciphertext** — never the plaintext. Multiple providers can coexist later.

File shape on disk (illustrative — values are ciphertext, not real keys):

```json
{ "anthropic": "BASE64_ENCRYPTED_BLOB" }
```

### Step 2: Create `src/main/secrets.ts`

```ts
import { app, safeStorage } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'

function secretsPath(): string {
  return join(app.getPath('userData'), 'secrets.json')
}

async function readStore(): Promise<Record<string, string>> {
  try {
    const raw = await fs.readFile(secretsPath(), 'utf8')
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {}
  } catch {
    return {} // missing file or bad JSON → empty store
  }
}

async function writeStore(store: Record<string, string>): Promise<void> {
  await fs.writeFile(secretsPath(), JSON.stringify(store), 'utf8')
}

/**
 * Encrypt and persist a secret under `id`. Throws if OS encryption is
 * unavailable (e.g. Linux without a keyring) — the caller surfaces this to
 * the user rather than storing plaintext.
 */
export async function setSecret(id: string, value: string): Promise<void> {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('OS secure storage is unavailable on this system')
  }
  const cipher = safeStorage.encryptString(value).toString('base64')
  const store = await readStore()
  store[id] = cipher
  await writeStore(store)
}

/** True if a secret is stored under `id`. Does NOT decrypt or return the value. */
export async function hasSecret(id: string): Promise<boolean> {
  const store = await readStore()
  return typeof store[id] === 'string' && store[id].length > 0
}

/** Remove the secret under `id` (no-op if absent). */
export async function deleteSecret(id: string): Promise<void> {
  const store = await readStore()
  if (id in store) {
    delete store[id]
    await writeStore(store)
  }
}

/**
 * Decrypt and return the secret under `id`, or null if absent.
 * MAIN PROCESS ONLY — never expose this over IPC. Plan 082's backend calls it.
 */
export async function getSecret(id: string): Promise<string | null> {
  const store = await readStore()
  const cipher = store[id]
  if (!cipher) return null
  try {
    return safeStorage.decryptString(Buffer.from(cipher, 'base64'))
  } catch {
    return null // corrupted / re-keyed OS credential
  }
}

/** Convenience alias used by the Anthropic backend (Plan 082). */
export const ANTHROPIC_KEY_ID = 'anthropic'
```

**Verify**: `npm run typecheck` → exit 0.

### Step 3: Add IPC channels and `PlanfoldApi` methods

In `src/shared/ipc.ts`:

1. Add to the `PlanfoldApi` interface (after `setWindowControlsTheme`):
   ```ts
   setApiKey(id: string, value: string): Promise<void>
   hasApiKey(id: string): Promise<boolean>
   deleteApiKey(id: string): Promise<void>
   ```
   There is deliberately **no** `getApiKey` — the renderer must never read a key.

2. Add to the `IPC` channel map:
   ```ts
   setApiKey: 'secrets:setApiKey',
   hasApiKey: 'secrets:hasApiKey',
   deleteApiKey: 'secrets:deleteApiKey',
   ```

**Verify**: `npm run typecheck` → fails in `src/preload/index.ts` and
`src/main/index.ts` (the new `PlanfoldApi` methods are not yet implemented) —
this is expected and fixed in steps 4–5.

### Step 4: Register the IPC handlers in `src/main/index.ts`

1. Extend the electron import on line 1:
   ```ts
   import { app, BrowserWindow, ipcMain, dialog, safeStorage } from 'electron'
   ```
   (`safeStorage` is imported here only to keep the import in one place; the
   actual encryption lives in `secrets.ts`. If you prefer, skip adding it here
   and rely solely on `secrets.ts` — but then remove it to avoid an unused
   import lint error. Simplest: do NOT add `safeStorage` to `index.ts`; only
   `secrets.ts` needs it.)

2. Add the import:
   ```ts
   import { setSecret, hasSecret, deleteSecret } from './secrets'
   ```

3. Inside `registerIpc()` (alongside the other `ipcMain.handle` calls), add:
   ```ts
   ipcMain.handle(IPC.setApiKey, (_event, id: string, value: string) => setSecret(id, value))
   ipcMain.handle(IPC.hasApiKey, (_event, id: string) => hasSecret(id))
   ipcMain.handle(IPC.deleteApiKey, (_event, id: string) => deleteSecret(id))
   ```

**Verify**: `npm run typecheck` → still failing only in `src/preload/index.ts`.

### Step 5: Bridge the methods in the preload

In `src/preload/index.ts`, add to the `api` object:

```ts
setApiKey: (id, value) => ipcRenderer.invoke(IPC.setApiKey, id, value),
hasApiKey: (id) => ipcRenderer.invoke(IPC.hasApiKey, id),
deleteApiKey: (id) => ipcRenderer.invoke(IPC.deleteApiKey, id),
```

**Verify**: `npm run typecheck` → exit 0. `npm run build` → exit 0.

### Step 6: Test `secrets.ts` with `safeStorage` mocked

Create `src/main/secrets.test.ts`. `safeStorage` and `app` come from `electron`,
which must be mocked (there is no real Electron runtime under Vitest). Use a
temp dir for `userData`. Model the file-IO style on existing main-process tests.

```ts
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { promises as fs } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

// In-memory fake: encrypt = reversible base64 of "enc:"+value
vi.mock('electron', () => {
  const dir = join(tmpdir(), `planfold-secrets-test-${process.pid}`)
  return {
    app: { getPath: () => dir },
    safeStorage: {
      isEncryptionAvailable: () => true,
      encryptString: (s: string) => Buffer.from('enc:' + s, 'utf8'),
      decryptString: (b: Buffer) => b.toString('utf8').replace(/^enc:/, '')
    }
  }
})

import { setSecret, hasSecret, getSecret, deleteSecret } from './secrets'

const dir = join(tmpdir(), `planfold-secrets-test-${process.pid}`)

describe('secrets store', () => {
  beforeEach(async () => {
    await fs.rm(dir, { recursive: true, force: true })
    await fs.mkdir(dir, { recursive: true })
  })

  it('round-trips a secret through encryption', async () => {
    await setSecret('anthropic', 'sk-test-VALUE')
    expect(await getSecret('anthropic')).toBe('sk-test-VALUE')
  })

  it('does not persist the plaintext on disk', async () => {
    await setSecret('anthropic', 'sk-test-VALUE')
    const raw = await fs.readFile(join(dir, 'secrets.json'), 'utf8')
    expect(raw).not.toContain('sk-test-VALUE')
  })

  it('hasSecret reflects presence without returning the value', async () => {
    expect(await hasSecret('anthropic')).toBe(false)
    await setSecret('anthropic', 'sk-x')
    expect(await hasSecret('anthropic')).toBe(true)
  })

  it('deleteSecret removes the key', async () => {
    await setSecret('anthropic', 'sk-x')
    await deleteSecret('anthropic')
    expect(await hasSecret('anthropic')).toBe(false)
    expect(await getSecret('anthropic')).toBeNull()
  })

  it('getSecret returns null for an unknown id', async () => {
    expect(await getSecret('nope')).toBeNull()
  })
})
```

> If `app.getPath` in the mock cannot be a constant dir because Vitest isolates
> modules, compute `dir` the same way in both the mock factory and the test
> body (as shown). Do not use a real `sk-...` value anywhere.

**Verify**: `npx vitest run src/main/secrets.test.ts` → 5 tests pass.

## Test plan

- New `src/main/secrets.test.ts`: round-trip, **plaintext-not-on-disk** (the
  security-critical assertion), `hasSecret`, `deleteSecret`, unknown-id null.
- `electron` is mocked with a reversible fake `safeStorage`.
- Verification: `npm test` → all pass including the 5 new tests.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0
- [ ] `npm test` exits 0; `src/main/secrets.test.ts` has 5 passing tests
- [ ] `npm run build` exits 0
- [ ] `grep -rn "getApiKey" src/shared/ipc.ts src/preload/index.ts` returns **no matches** (no key-read path is exposed to the renderer)
- [ ] `grep -rn "getSecret" src/preload/index.ts` returns no matches
- [ ] No files outside the in-scope list are modified (`git status`)
- [ ] `docs/plans/README.md` status row for 081 updated

## STOP conditions

Stop and report back if:

- `safeStorage` is not exported by the installed `electron` types (version
  drift below 31) — the API-key storage strategy needs revisiting.
- The drift check shows `src/shared/ipc.ts` already added secret/provider
  channels (the concurrent provider batch landed) — reconcile, don't duplicate.
- You find yourself needing to send a key value *to* the renderer to make
  Plan 083 work — that violates the security requirement; STOP and report
  (the renderer should only ever call `setApiKey`/`hasApiKey`/`deleteApiKey`).

## Maintenance notes

- **A reviewer must verify** no code path returns a decrypted key over IPC.
  `getSecret` is main-process only and is consumed by Plan 082's backend.
- On Linux without a keyring, `setSecret` throws; Plan 083's UI should catch
  this and show "secure storage unavailable" rather than silently failing.
- Rotation/forgotten-key UX (a "Remove key" button) is wired in Plan 083 via
  `deleteApiKey`.
- If the OS credential is re-keyed (e.g. user resets their login keychain),
  `getSecret` returns null on the decrypt failure; the backend then surfaces a
  "no/invalid API key" error and the user re-enters it.
