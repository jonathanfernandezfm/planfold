# Plan 162 — Server-controlled remote config client + announcement banner

**Planned against commit e25bc94**

## Goal

Let the team remotely control application configuration, feature flags, and
announcements from a backend service, fetched at runtime and cached locally.
The fetch is anonymous (no user identity sent). The app remains fully functional
offline — it falls back to the last cached config, then to built-in defaults.
A fetch failure is non-fatal.

## Why

- Enables server-driven feature flags without shipping a new app build.
- Allows the team to push in-app announcements (info or warnings) to users.
- Provides a `minSupportedVersion` signal for future deprecation notices.
- Matches Plan 160's backend contract (this plan consumes it).

## Current state (as of e25bc94)

- `src/shared/ipc.ts` exports `PlanfoldApi` and `IPC` — both grow by one entry.
- `src/preload/index.ts` exposes the IPC bridge via `contextBridge`.
- `src/main/index.ts` registers handlers; `configPath()` calls `app.getPath('userData')`.
- `src/main/config.ts` reads/writes a JSON file in `userData` — same pattern used here.
- No `src/main/backend.ts` or `src/main/remote-config.ts` yet.
- No `src/renderer/src/config/` directory yet.

## Backend contract (base URL: `PLANFOLD_BACKEND_URL` ?? `http://localhost:8787`)

```
GET /config
→ {
    flags: Record<string, boolean>,
    announcement: { id: string, title: string, body: string, level: "info" | "warn" } | null,
    minSupportedVersion: string | null
  }
```

Anonymous GET — no auth header, no user identity.

## Consumes / shares with siblings

- Consumes Plan 160's `/config` endpoint contract (identical shape).
- Shares IPC files with Plans 161 / 163 / 164 — all additions are at the ends
  of their respective lists; merge conflicts are unlikely.

## Ordered implementation steps

### Step 1 — `src/main/backend.ts`

Tiny helper module: `backendBaseUrl()` and `backendFetch(path)`.

```ts
export function backendBaseUrl(): string {
  return process.env.PLANFOLD_BACKEND_URL ?? 'http://localhost:8787'
}
export async function backendFetch(path: string): Promise<Response> {
  return fetch(`${backendBaseUrl()}${path}`)
}
```

### Step 2 — `src/shared/ipc.ts`

Add `RemoteConfig` type:

```ts
export interface RemoteAnnouncement {
  id: string
  title: string
  body: string
  level: 'info' | 'warn'
}

export interface RemoteConfig {
  flags: Record<string, boolean>
  announcement: RemoteAnnouncement | null
  minSupportedVersion: string | null
}
```

Append to `PlanfoldApi`:
```ts
getRemoteConfig(): Promise<RemoteConfig>
```

Append to `IPC`:
```ts
getRemoteConfig: 'config:remote'
```

### Step 3 — `src/main/remote-config.ts`

- `DEFAULT_REMOTE_CONFIG` constant.
- `fetchRemoteConfig()` — GET /config via `backendFetch`, validates shape, returns `RemoteConfig`.
- `getCachedRemoteConfig(cacheDir)` / `setCachedRemoteConfig(cacheDir, config)` — read/write
  `remote-config.json` inside `userData`.
- `loadRemoteConfig(cacheDir)` — try network → update cache + return; on failure return
  cache ?? DEFAULT_REMOTE_CONFIG. Never throws.

### Step 4 — `src/preload/index.ts`

Append:
```ts
getRemoteConfig: () => ipcRenderer.invoke(IPC.getRemoteConfig)
```

### Step 5 — `src/main/index.ts`

Import `loadRemoteConfig` from `./remote-config`. Append handler:
```ts
ipcMain.handle(IPC.getRemoteConfig, () => loadRemoteConfig(app.getPath('userData')))
```

### Step 6 — `src/renderer/src/config/useRemoteConfig.ts`

Hook: calls `window.planfold.getRemoteConfig()` once on mount, returns
`{ flags, announcement, minSupportedVersion, loading }`.

### Step 7 — `src/renderer/src/config/AnnouncementBanner.tsx`

Dismissible banner component. Dismissal is persisted per `announcement.id`
in `localStorage`. Level `info` → neutral/accent styling, `warn` → doing (amber) styling.
Tailwind utilities only.

### Step 8 — `src/renderer/src/App.tsx`

Import `useRemoteConfig` and `AnnouncementBanner`. Mount the banner in the
workspace `<main>` container, above the WorkspaceHeader (when vault is set).
Minimal, localized edit — does not disrupt the layout.

### Step 9 — Tests

- `src/main/remote-config.test.ts`
- `src/renderer/src/config/useRemoteConfig.test.tsx`
- Extend `src/main/ipc.test.ts` with `IPC.getRemoteConfig` characterization.

## Verification commands

```
pnpm install
pnpm typecheck    # must exit 0
pnpm test         # must exit 0, no skipped
pnpm build        # must exit 0
```

## In scope

- `backend.ts` helper, `remote-config.ts` logic, shared types, IPC wiring
- `useRemoteConfig` hook + `AnnouncementBanner` component
- Banner mount in `App.tsx` (workspace view only, not the vault-picker or settings view)
- Tests for all new logic
- Plan doc + README row update

## Out of scope

- Any identity/auth on the `/config` request
- Acting on `flags` (returned but not consumed yet — reserved for follow-up plans)
- Acting on `minSupportedVersion` (returned but not consumed yet)
- Backend implementation (Plan 160 owns that)
- Any UI for flags or version-block warnings

## Test plan

### `src/main/remote-config.test.ts`

1. **Success path** — mock `fetch` returns valid payload → `loadRemoteConfig` returns it,
   writes cache file, subsequent call without network returns cached value.
2. **Network failure** — `fetch` throws → returns cache when available, falls back to
   `DEFAULT_REMOTE_CONFIG` when cache is empty. Never throws.
3. **Malformed payload** — `fetch` returns `{}` or missing fields → falls back to
   `DEFAULT_REMOTE_CONFIG`. Never throws.
4. **Cache file corrupt** — `remote-config.json` contains invalid JSON → treated as no
   cache, falls back to defaults.

### `src/renderer/src/config/useRemoteConfig.test.tsx`

1. **Banner shown** — `getRemoteConfig` resolves with a non-null announcement → banner
   renders with title + body.
2. **Banner dismissed** — clicking dismiss sets `localStorage` key and hides banner.
3. **Previously dismissed** — `localStorage` key already set → banner not rendered.
4. **No announcement** — `announcement: null` → no banner rendered.

### `src/main/ipc.test.ts` extension

1. `config:remote` handler returns `DEFAULT_REMOTE_CONFIG` when fetch fails (network mocked).
2. `IPC.getRemoteConfig` constant maps to `'config:remote'`.

## STOP conditions

- If `pnpm typecheck` fails and the error is in a sibling plan's file, STOP and report.
- If `pnpm build` fails due to an import cycle, STOP and report with the cycle path.
- If `fetch` is not available in the Electron main process (Node < 18), STOP and report
  the Node version; do not polyfill.
