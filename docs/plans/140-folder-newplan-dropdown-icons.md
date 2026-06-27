# Plan 140 — Folder "New plan in this folder" + dropdown icons

**Planned at:** `3eb62b3`

## Goal

Two related UX improvements to the VaultTree context menus:

**Part A** — Add a "New plan in this folder" item to the folder right-click menu so users can
create a plan scoped to a specific folder without moving it afterwards.

**Part B** — Give sensible `iconoir-react` icons to all context-menu items that previously had
no icon (file menu: Rename, Move to, Status, Delete; folder menu: Rename folder, New subfolder,
Delete folder; new item: New plan in this folder).

## Files in scope

| File | Change |
|------|--------|
| `src/main/vault.ts` | `uniquePlanPath` + `createPlan` gain optional `folder` param; dir created with `fs.mkdir` if absent; `assertInsideVault` guards against traversal |
| `src/shared/ipc.ts` | `PlanfoldApi.createPlan(title, folder?)` signature update |
| `src/preload/index.ts` | Forward optional `folder` to IPC invoke |
| `src/main/index.ts` | IPC handler passes `folder` to `createPlan` |
| `src/renderer/src/components/VaultTree.tsx` | New `onNewPlanInFolder` prop; icons on all bare menu items; new folder menu item |
| `src/renderer/src/App.tsx` | `onNewPlanInFolder` callback: `createPlan(title, folder)` → `refresh()` → `openPlan()` |
| `src/main/vault.test.ts` | 5 new tests: `uniquePlanPath` with folder, `createPlan` in subfolder, collision avoidance, path-traversal guard |
| `src/renderer/src/components/VaultTree.test.tsx` | 1 new test: `onNewPlanInFolder` called with correct folder; `onNewPlanInFolder: noop` added to shared `base` fixture |

## Steps

### Step 1 — Extend vault layer (`vault.ts`)

`uniquePlanPath(vaultDir, title, folder?)` resolves the target dir as
`folder ? join(vaultDir, folder) : vaultDir` and searches for a unique slug there.

`createPlan(vaultDir, title, folder?)` calls `assertInsideVault` on the folder path,
then `fs.mkdir(dir, { recursive: true })`, then `uniquePlanPath` with the folder.
Backward-compatible: callers that omit `folder` behave identically to before.

### Step 2 — Thread folder through IPC seam

`PlanfoldApi.createPlan(title, folder?)` in `shared/ipc.ts`;
preload `createPlan: (title, folder) => invoke(IPC.createPlan, title, folder)`;
main handler `async (_event, title, folder?) => createPlan(await requireVault(), title, folder)`.

### Step 3 — VaultTree: new prop + folder menu item

Add `onNewPlanInFolder: (folder: string) => void` to `Props`.
In `renderFolder`, add the first item in the folder `ContextMenuContent`:

```tsx
<ContextMenuItem
  onClick={() => runFolderAction(() => onNewPlanInFolder(node.path))}
  onSelect={() => runFolderAction(() => onNewPlanInFolder(node.path))}
>
  <span className="flex items-center gap-2">
    <PagePlus width={14} height={14} aria-hidden />
    New plan in this folder
  </span>
</ContextMenuItem>
```

### Step 4 — VaultTree: icons on all bare menu items

Icons added using the existing `<span className="flex items-center gap-2"><Icon .../> Label</span>` pattern:

| Item | Icon |
|------|------|
| Rename (file) | `EditPencil` |
| Move to (file, sub-trigger) | `ArrowRight` |
| Status (file, sub-trigger) | `Label` |
| Delete (file) | `Trash` |
| Rename folder | `EditPencil` |
| New subfolder | `FolderPlus` |
| Delete folder | `Trash` |
| New plan in this folder | `PagePlus` |

### Step 5 — App.tsx: onNewPlanInFolder handler

```ts
const onNewPlanInFolder = useCallback(
  async (folder: string): Promise<void> => {
    const path = await window.planfold.createPlan('Untitled plan', folder)
    await refresh()
    await openPlan(path)
  },
  [refresh, openPlan]
)
```

Pass to `<VaultTree onNewPlanInFolder={onNewPlanInFolder} ... />`.

## Verification

```sh
pnpm typecheck   # must pass with zero errors
pnpm test        # 624 tests pass (619 pre-existing + 5 new)
pnpm build       # all three bundles build cleanly
```

## Done criteria

- [ ] Right-clicking a folder shows "New plan in this folder" as the first item.
- [ ] Clicking it creates a `.md` stub in that folder, refreshes the tree, and selects the new plan.
- [ ] Creating in a nested folder that doesn't exist yet works (dir auto-created).
- [ ] A path outside the vault (`../evil`) is rejected.
- [ ] All file context-menu items now show an icon; all folder context-menu items too.
- [ ] Typecheck, tests (≥ 624 passing), and build all green.
