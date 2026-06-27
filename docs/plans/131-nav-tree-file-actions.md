# Plan 131 — Nav-tree plan-row file actions (duplicate / copy path / reveal / export)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the next
> step. If anything in the "STOP conditions" section occurs, stop and report —
> do not improvise. When done, update the status row for this plan in
> `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat 4d6edbc..HEAD -- src/renderer/src/components/VaultTree.tsx src/renderer/src/App.tsx src/renderer/src/components/VaultTree.test.tsx src/main/index.ts src/main/ipc.test.ts src/shared/ipc.ts src/preload/index.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: LOW
- **Depends on**: none
- **Category**: dx (vault management UX)
- **Planned at**: commit `4d6edbc`, 2026-06-27

## Why

Managing plan files from the nav tree is limited to rename / move / status /
delete. Four common file-handling operations are missing and currently require
the user to leave the app or reach for another tool:

- **Duplicate** — there is no way to clone a plan as a starting point for a
  variant. The only path is copy-paste into a new plan.
- **Copy path** — no quick way to grab a plan's absolute filesystem path for a
  terminal / script / link.
- **Reveal in file manager** — no way to open the plan's folder in Finder /
  Explorer.
- **Export…** — a plan lives only inside the vault; there is no "save a copy
  elsewhere as Markdown" action.

All four are natural members of the existing plan-row context menu and reuse
existing IPC primitives (`readPlan`, `savePlan`) plus two small new IPC channels
for the main-process-only actions (`shell.showItemInFolder`,
`dialog.showSaveDialog`).

## Stack / conventions (match these)

- Electron 31 + React 18 + TypeScript + Tailwind v4 + Vitest. Package manager
  is **pnpm**.
- **All styling MUST be Tailwind utilities in JSX.** Do NOT edit `global.css`,
  do NOT add `dark:` variants (dark mode is handled by the token layer). Use
  existing theme tokens only.
- Icons from `iconoir-react`.
- IPC pattern: add to the `IPC` map + `PlanfoldApi` in `src/shared/ipc.ts`,
  expose in `src/preload/index.ts`, handle in `src/main/index.ts`. Path-bearing
  args validated via `assertString` + `assertInsideVault(dir, path)` (see
  `readPlan`/`writePlan` handlers, `src/main/index.ts:106-118`).
- Tests co-located `*.test.ts(x)`; `.tsx` uses jsdom. Path aliases: `@shared`
  → `src/shared`, `@ui` → `src/renderer/src/ui`.

## Current state

All excerpts are from `src/renderer/src/components/VaultTree.tsx`,
`src/renderer/src/App.tsx`, `src/main/index.ts`, `src/shared/ipc.ts`, and
`src/preload/index.ts` at commit `4d6edbc`.

### Plan-row context menu (`VaultTree.tsx:308-349`)

The plan row's `<ContextMenuContent>` renders Rename, a "Move to" submenu, a
"Status" submenu, a separator, and Delete:

```tsx
<ContextMenuContent onCloseAutoFocus={(ev) => ev.preventDefault()}>
  <ContextMenuItem onSelect={() => startRename(target)}>Rename</ContextMenuItem>
  <ContextMenuSub>
    <ContextMenuSubTrigger>Move to</ContextMenuSubTrigger>
    <ContextMenuSubPanel>
      <ContextMenuItem onClick={() => movePlan('')} onSelect={() => movePlan('')}>
        Root
      </ContextMenuItem>
      {/* …folders… */}
    </ContextMenuSubPanel>
  </ContextMenuSub>
  <ContextMenuSub>
    <ContextMenuSubTrigger>Status</ContextMenuSubTrigger>
    <ContextMenuSubPanel>
      {STATUS_OPTIONS.map((s) => (
        <ContextMenuItem key={s.value} onClick={() => setStatusAction(s.value)} onSelect={() => setStatusAction(s.value)}>
          {/* … */}
        </ContextMenuItem>
      ))}
    </ContextMenuSubPanel>
  </ContextMenuSub>
  <ContextMenuSeparator />
  <ContextMenuItem danger onSelect={() => onDelete(e.path)}>
    Delete
  </ContextMenuItem>
</ContextMenuContent>
```

The `Props` interface (`VaultTree.tsx:21-35`) holds the callbacks. Note the
**double-fire guard** pattern: submenu items attach BOTH `onClick` and
`onSelect`, so `movePlan`/`setStatusAction` use a `let handled` flag +
`setTimeout(…, 0)` reset to avoid firing twice (`VaultTree.tsx:194-211`). The
**top-level** items (Rename, Delete) attach only `onSelect` and need no guard —
the new actions follow that top-level `onSelect`-only shape.

### App handlers (`App.tsx`)

`App.tsx:379-437` defines the `onMove`/`onRename`/`onDelete`/`onSetStatus`/
`onNewFolder`/`onRenameFolder`/`onDeleteFolder` callbacks and passes them to
`<VaultTree …/>` around `App.tsx:529-542`. The component already has the helpers
the new actions need:

- `openPlan(path)` (`App.tsx:256-260`) — `setSelectedPath` + `readPlan`.
- `refresh()` (`App.tsx:113-120`) — re-lists plans + folders.
- `entries` state — the `VaultEntry[]`, used to look up a plan's title by path.

### IPC + preload (`src/shared/ipc.ts`, `src/preload/index.ts`, `src/main/index.ts`)

`PlanfoldApi` (ipc.ts:19-44) lists the renderer-facing methods; the `IPC` map
(ipc.ts:46-71) maps method names to channel strings. The preload
(`src/preload/index.ts:6-35`) is a 1:1 `ipcRenderer.invoke` bridge. Path-bearing
handlers in `registerIpc()` (`src/main/index.ts:72-221`) use the local
`assertString` + `requireVault()` + `assertInsideVault(dir, path)` sequence
(index.ts:96-118). `shell` is NOT currently imported in `index.ts` (only `app`,
`BrowserWindow`, `ipcMain`, `dialog` are — index.ts:1); it must be added.

## Scope

### Actions & wiring

- **Duplicate** — new `VaultTree` prop `onDuplicate(path: string)`. In
  `App.tsx`: derive the title by finding the entry in `entries`, then
  `const np = await window.planfold.savePlan(<derived title> + ' copy', await window.planfold.readPlan(path))`,
  then `await refresh()`, then `openPlan(np)`.
- **Copy path** — renderer-only: `await navigator.clipboard.writeText(e.path)`.
  No IPC. Stays inline in `VaultTree` (a brief "Copied" affordance via local
  state).
- **Reveal in file manager** — new IPC `vault:reveal` → Electron
  `shell.showItemInFolder(path)`.
- **Export…** — new IPC `vault:exportPlan` → `dialog.showSaveDialog` (default
  filename `${title}.md`, filter
  `[{ name: 'Markdown', extensions: ['md'] }]`) then
  `fs.promises.writeFile(chosen, raw)`. Returns `boolean` (false if cancelled).

### Files in scope

- `src/shared/ipc.ts` — add `reveal: 'vault:reveal'` and
  `exportPlan: 'vault:exportPlan'` to the `IPC` map; add
  `revealInFolder(path: string): Promise<void>` and
  `exportPlan(title: string, raw: string): Promise<boolean>` to `PlanfoldApi`.
- `src/preload/index.ts` — expose `revealInFolder` and `exportPlan`.
- `src/main/index.ts` — import `shell`; add the two handlers (validate inputs;
  `assertString` → `requireVault()` → `assertInsideVault(dir, path)` →
  `shell.showItemInFolder` / `dialog.showSaveDialog` + `fs.promises.writeFile`).
- `src/renderer/src/components/VaultTree.tsx` — extend `Props` with `onDuplicate`,
  `onReveal`, `onExport` (Copy path stays inline). Add the new menu group with a
  `ContextMenuSeparator` between Status and the Delete separator. Use iconoir
  icons. Top-level items use `onSelect`-only (no double-fire guard).
- `src/renderer/src/App.tsx` — add `onDuplicate`, `onReveal`, `onExport`
  handlers; pass them to `<VaultTree …/>`.
- `src/renderer/src/components/VaultTree.test.tsx` — assert the 4 new menu items
  render and that Duplicate/Reveal/Export fire their callbacks (Copy path
  asserted via mocked `navigator.clipboard`).
- `src/main/ipc.test.ts` — assert the new channel constants + the
  reveal/export handlers' validation (no-vault + outside-vault + bad-args).

### Files explicitly OUT of scope

- `global.css`, `tailwind.css` — no CSS/token changes.
- `.gitignore`, `package.json` — no dependency or ignore changes.
- Any other `VaultTree`/`App` behavior (move/rename/status/delete unchanged).
- No new npm deps (Electron's `shell`/`dialog`/`fs` are already available).

## Steps

### 1. Shared IPC contract (`src/shared/ipc.ts`)

- Add to `PlanfoldApi`:

  ```ts
  revealInFolder(path: string): Promise<void>
  exportPlan(title: string, raw: string): Promise<boolean>
  ```

- Add to the `IPC` map:

  ```ts
  reveal: 'vault:reveal',
  exportPlan: 'vault:exportPlan',
  ```

### 2. Preload bridge (`src/preload/index.ts`)

Expose the two methods:

```ts
revealInFolder: (path) => ipcRenderer.invoke(IPC.reveal, path),
exportPlan: (title, raw) => ipcRenderer.invoke(IPC.exportPlan, title, raw)
```

### 3. Main-process handlers (`src/main/index.ts`)

- Add `shell` to the `electron` import (index.ts:1).
- Import `promises as fs` from `fs` (the file already imports from `path`/`os`;
  add the `fs` import). Note `src/main/vault.ts` already uses `fs.promises` —
  match that style (`import { promises as fs } from 'fs'`).
- `vault:reveal` handler:

  ```ts
  ipcMain.handle(IPC.reveal, async (_event, path: string) => {
    assertString(path)
    const dir = await requireVault()
    await assertInsideVault(dir, path)
    shell.showItemInFolder(path)
  })
  ```

- `vault:exportPlan` handler (default filename `${title}.md`, Markdown filter,
  returns `false` when cancelled):

  ```ts
  ipcMain.handle(IPC.exportPlan, async (_event, title: string, raw: string) => {
    assertString(title)
    assertString(raw)
    await requireVault()
    if (!mainWindow) return false
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath: `${title}.md`,
      filters: [{ name: 'Markdown', extensions: ['md'] }]
    })
    if (result.canceled || !result.filePath) return false
    await fs.writeFile(result.filePath, raw, 'utf8')
    return true
  })
  ```

  > NOTE: `exportPlan` writes to a user-chosen path OUTSIDE the vault (that is
  > the whole point of export), so `assertInsideVault` is intentionally NOT
  > applied to the export destination — validating it against the vault would
  > reject every legitimate export. The `requireVault()` call is kept (and placed
  > before the dialog, for fail-fast) so export still errors loudly when no vault
  > is configured at all. The reveal handler DOES validate inside-vault, because
  > it reveals a plan that must live in the vault. See STOP conditions for the
  > resolution if this is contentious.

### 4. `VaultTree.tsx` — extend Props + add menu items

- Extend `Props` with:

  ```ts
  onDuplicate: (path: string) => void
  onReveal: (path: string) => void
  onExport: (path: string, title: string, raw: string) => void
  ```

- Destructure the new props in the component body.
- Add a `copiedPath` local state (string | null) for the Copy-path affordance.
- Add the new group to the plan-row `ContextMenuContent`, BETWEEN the Status
  submenu and the existing Delete separator:

  ```tsx
  <ContextMenuSeparator />
  <ContextMenuItem onSelect={() => onDuplicate(e.path)}>
    <span className="flex items-center gap-2"><Copy width={14} height={14} aria-hidden />Duplicate</span>
  </ContextMenuItem>
  <ContextMenuItem onSelect={() => void copyPath(e.path)}>
    <span className="flex items-center gap-2"><PasteClipboard width={14} height={14} aria-hidden />{copiedPath === e.path ? 'Copied' : 'Copy path'}</span>
  </ContextMenuItem>
  <ContextMenuItem onSelect={() => onReveal(e.path)}>
    <span className="flex items-center gap-2"><Folder width={14} height={14} aria-hidden />Reveal in file manager</span>
  </ContextMenuItem>
  <ContextMenuItem onSelect={() => onExport(e.path, e.title, /* raw via prop or read */ '')}>
    <span className="flex items-center gap-2"><Download width={14} height={14} aria-hidden />Export…</span>
  </ContextMenuItem>
  ```

  The `onExport` signature is `(path, title, raw)`; `VaultTree` does not hold the
  raw markdown, so it passes `(e.path, e.title, '')` and `App.tsx`'s
  `onExport` reads the raw itself (see Step 5) — i.e. `VaultTree` only forwards
  path + title and `App` fetches raw. Concretely, `App.tsx`'s handler ignores
  the `raw` arg from `VaultTree` and reads fresh.

  > Simpler contract: make `VaultTree`'s `onExport` `(path: string, title:
  > string) => void` and let `App` read the raw. The plan body above shows the
  > three-arg form per the brief; either is acceptable as long as `App`
  > ultimately calls `window.planfold.exportPlan(title, raw)` with fresh raw.

- Import the new icons: `Copy`, `PasteClipboard`, `Download` (`Folder` is already
  imported). All three are exported by the installed `iconoir-react`.
- Implement `copyPath`:

  ```ts
  const copyPath = async (path: string): Promise<void> => {
    await navigator.clipboard.writeText(path)
    setCopiedPath(path)
    window.setTimeout(() => setCopiedPath(null), 1200)
  }
  ```

- The items are top-level `ContextMenuItem`s with `onSelect` only — no
  double-fire guard (matching Rename/Delete). The double-fire guard is only for
  submenu items that attach both `onClick` and `onSelect`.

### 5. `App.tsx` — add the three handlers + wire props

- `onDuplicate`:

  ```ts
  const onDuplicate = useCallback(
    async (path: string): Promise<void> => {
      const source = entries.find((e) => e.path === path)
      const title = source?.title ?? 'Plan'
      const rawContent = await window.planfold.readPlan(path)
      const np = await window.planfold.savePlan(`${title} copy`, rawContent)
      await refresh()
      await openPlan(np)
    },
    [entries, refresh, openPlan]
  )
  ```

- `onReveal`:

  ```ts
  const onReveal = useCallback(
    async (path: string): Promise<void> => {
      await window.planfold.revealInFolder(path)
    },
    []
  )
  ```

- `onExport` (reads fresh raw; `VaultTree` forwards path + title):

  ```ts
  const onExport = useCallback(
    async (path: string, title: string): Promise<void> => {
      const rawContent = await window.planfold.readPlan(path)
      await window.planfold.exportPlan(title, rawContent)
    },
    []
  )
  ```

- Pass `onDuplicate`, `onReveal`, `onExport` to `<VaultTree …/>` (around
  `App.tsx:529`).

### 6. Tests

- `VaultTree.test.tsx`:
  - Add `onDuplicate`/`onReveal`/`onExport` stubs to the `base` props object.
  - Test: open a plan row's context menu → all four new items are present
    (`getByRole('menuitem', { name: /Duplicate/ })`, `'Copy path'`,
    `'Reveal in file manager'`, `'Export…'`).
  - Test: clicking Duplicate fires `onDuplicate` with the path; clicking Reveal
    fires `onReveal`; clicking Export fires `onExport` with path + title.
  - Test: Copy path calls `navigator.clipboard.writeText` with the path (mock
    `navigator.clipboard` via `vi.stubGlobal`/Object.defineProperty).
- `ipc.test.ts`:
  - Mock `shell` (add `shell: { showItemInFolder: vi.fn() }`) and
    `dialog.showSaveDialog` in the `electron` mock.
  - Assert `IPC.reveal === 'vault:reveal'` and `IPC.exportPlan ===
    'vault:exportPlan'`.
  - `vault:reveal` throws `'No vault selected'` with no vault; throws on a
    non-string path (`'Invalid argument'`); throws on an outside-vault path;
    calls `shell.showItemInFolder` for an in-vault file.
  - `vault:exportPlan` returns `false` when the save dialog is cancelled;
    throws `'No vault selected'`/`'Invalid argument'` on bad args; writes the
    file when a path is chosen (assert the default-path is `${title}.md` and the
    Markdown filter is present).

## Verification (run from the worktree root with pnpm)

1. `pnpm install --frozen-lockfile`.
2. `pnpm typecheck` → no errors.
3. `pnpm test` → all green, including the new/extended tests.
4. `pnpm lint` → clean.

## Done criteria (machine-checkable)

- The plan-row context menu shows **Duplicate / Copy path / Reveal in file
  manager / Export…** in a new group above Delete.
- Duplicate creates a `<title> copy` plan and opens it.
- Copy path writes the absolute path to the clipboard.
- Reveal opens the OS file manager at the plan.
- Export writes the plan's Markdown to a user-chosen `.md` file (or returns
  false on cancel).
- `pnpm typecheck`, `pnpm test`, and `pnpm lint` all pass.

## Test plan

New/extended: `VaultTree.test.tsx` (4-item render + per-action callback tests),
`ipc.test.ts` (channel constants + reveal/export validation + export happy path).
No manual-only checks; all gates are automated.

## Maintenance notes

- If a future plan threads raw plan content into `VaultTree` (e.g. via a
  selection store), `onExport` can drop its `readPlan` round-trip.
- The export destination is intentionally NOT validated against the vault (it is
  a user-chosen external path). If a future hardening pass wants to constrain
  exports to an allow-list, it goes in the `vault:exportPlan` handler.
- Copy-path's "Copied" affordance uses a 1.2 s local timeout; if a global toast
  system lands later, route this through it.

## STOP conditions

- The cited line ranges (`VaultTree.tsx:308-349`, the double-fire guard at
  `194-211`, `App.tsx` handlers) do not match the live code at `4d6edbc` (drift
  since this plan was written). Re-run the drift check above.
- `iconoir-react` does not export one of `Copy` / `PasteClipboard` / `Download` /
  `Folder` (it does at the pinned version — verified — but if a bump drops one,
  substitute another exported icon and proceed).
- A verification command (`pnpm typecheck` / `test` / `lint`) fails twice after a
  reasonable fix.
- The change requires touching files outside the "Files in scope" list.
- The `vault:exportPlan` "no inside-vault check on the export destination"
  decision is unacceptable to the maintainer — stop and confirm the intended
  behavior (the handler as written cannot both export outside the vault AND
  assert inside it).
