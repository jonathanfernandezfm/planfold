# Plan 164 — Changelog from backend service (Help → Changelog dialog)

Planned against commit **e25bc94**.

## Goal

Wire the inert Help → "Changelog" `DropdownMenuItem` to open a Radix Dialog that
fetches versioned release notes from the backend service (`GET /changelog`) and
renders them. Offline/network-failure must never crash; the dialog shows a
graceful fallback instead. No identity is sent (anonymous request).

## Why

The Help menu already has the Changelog item (plan 016, DONE). It currently has no
`onSelect` and no `<ArrowUpRight>` link behaviour — it is completely inert. Plan
160 established a backend service contract; plan 164 consumes it.

## Current state (excerpts read from commit e25bc94)

**`src/renderer/src/App.tsx` lines 787–791 — the inert Changelog item:**
```tsx
<DropdownMenuItem className="flex items-center gap-2">
  <ClockRotateRight width={14} height={14} aria-hidden />
  Changelog
  <ArrowUpRight width={14} height={14} aria-hidden />
</DropdownMenuItem>
```

**`src/shared/ipc.ts` — PlanfoldApi + IPC map ends:**
```ts
listBranches(path: string): Promise<string[]>
…
listBranches: 'repos:listBranches'
```

**`src/preload/index.ts` — last entry:**
```ts
listBranches: (path) => ipcRenderer.invoke(IPC.listBranches, path)
```

**`src/main/index.ts` — IPC registration ends at `ipcMain.handle(IPC.backendStatus,…)`**

## Backend contract (from plan 160)

Base URL: `process.env.PLANFOLD_BACKEND_URL` ?? `'http://localhost:8787'`

```
GET /changelog
→ { entries: Array<{ version: string, date: string, title?: string, notes: string[] }> }
```

## Ordered implementation steps

1. **`src/shared/ipc.ts`** — add `ChangelogEntry` type, append `getChangelog` to
   `PlanfoldApi`, append `changelog: 'changelog:list'` to `IPC`.

2. **`src/main/backend.ts`** — tiny helper: `backendBaseUrl()` + `backendFetch`.

3. **`src/main/changelog.ts`** — `fetchChangelog(): Promise<ChangelogEntry[]>` using
   `backendFetch`. Validates shape defensively. Caches last-good to
   `app.getPath('userData')/changelog-cache.json`. On failure returns cache ?? `[]`.
   Never throws.

4. **`src/preload/index.ts`** — append `getChangelog` entry.

5. **`src/main/index.ts`** — import `fetchChangelog`, append
   `ipcMain.handle(IPC.changelog, …)`.

6. **`src/renderer/src/components/ChangelogDialog.tsx`** — Radix Dialog via `@ui`
   tokens. On open calls `window.planfold.getChangelog()`. Loading state while
   fetching. Renders entries (version+date header, notes list). Empty → friendly
   fallback.

7. **`src/renderer/src/App.tsx`** — add `changelogOpen` state; add to `ModalName`
   union + `openModal`; wire `onSelect` on the Changelog item; mount
   `<ChangelogDialog>` near the other dialogs at end of tree.

8. **Tests:**
   - `src/main/changelog.test.ts`
   - `src/renderer/src/components/ChangelogDialog.test.tsx`
   - IPC characterization in `src/main/ipc.test.ts` (append new describe block)

## Verification commands (run from worktree root)

```
pnpm typecheck   # expect: exit 0, no errors
pnpm test        # expect: all suites pass
pnpm build       # expect: exit 0, electron-vite build succeeds
```

## In scope

- Anonymous GET /changelog fetch
- Defensive validation + cache
- Dialog UI (loading / entries / fallback)
- IPC plumbing (shared types, preload, main handler)
- Tests for all three new files

## Out of scope

- Auth / user identity on the request
- Polling / auto-refresh while dialog is open
- Pagination of changelog entries
- Any backend implementation (plan 160 owns that)

## Test plan

| Test file | Scenario |
|---|---|
| `src/main/changelog.test.ts` | success → returns entries + writes cache |
| | network failure → returns cache entries |
| | network failure + no cache → returns [] |
| | malformed payload → returns [] (never throws) |
| `ChangelogDialog.test.tsx` | renders entry list when getChangelog resolves |
| | shows fallback when getChangelog returns [] |
| | shows loading state briefly |
| `ipc.test.ts` (appended describe) | `changelog:list` handler is registered + returns [] shape |

## STOP conditions

- If `pnpm typecheck` fails in a way not fixable within plan scope → stop + report
- If `pnpm test` fails outside of the three new test files → stop + report (do not
  break existing tests)
- If `pnpm build` fails with a bundler error outside this plan's files → stop + report

## Dependencies

- Consumes plan 160's backend contract (base URL + /changelog endpoint)
- Shares IPC files with concurrent sibling plans — all edits are **additive** (append
  only); no existing lines modified in ipc.ts, preload, or index.ts handler block
