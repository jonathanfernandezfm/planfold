# Plan 153 — Nav-tree: delete confirmation dialog + folder context-menu parity

**Planned at commit:** `e25bc94`
**Priority:** P2 · **Effort:** S–M · **Risk:** LOW · **Depends on:** — (131 file actions shipped)

## Why this matters

Deleting a plan or folder from the nav tree is **immediate and irreversible**.
`onDelete`/`onDeleteFolder` fire the moment the context-menu item is clicked;
folder deletion is **recursive** in the vault layer (`fs.rm(target, { recursive:
true, force: true })` in `src/main/vault.ts`), so one mis-click can wipe an
entire subtree of plans with no warning and no undo. Every other destructive
desktop app gates this behind a confirmation.

Separately, the **folder** context menu lacks the "Copy path" and "Reveal in
file manager" actions that the **plan** context menu already has — a small,
easy parity win that reuses existing handlers.

## Current state (verified at `e25bc94`)

`src/renderer/src/components/VaultTree.tsx:401-406` — plan delete fires instantly:

```tsx
<ContextMenuItem danger onSelect={() => onDelete(e.path)}>
  <span className="flex items-center gap-2">
    <Trash width={14} height={14} aria-hidden />
    Delete
  </span>
</ContextMenuItem>
```

The folder context menu (later in the same file) has a similar immediate
`onDeleteFolder(node.path)` item and a smaller action set than the plan menu
(plan menu has Duplicate / Copy path / Reveal in file manager / Export at
`VaultTree.tsx:376-399`; folder menu has only New plan / Rename / New subfolder /
Delete).

A reusable Radix dialog primitive already exists at
`src/renderer/src/ui/Dialog.tsx` (see its test for usage). The plan menu's
`copyPath`/`onReveal` helpers are already in scope in this component
(`VaultTree.tsx:382-393`).

## Scope

**In scope:**
- `src/renderer/src/components/VaultTree.tsx` — add a confirmation step before
  both plan delete and folder delete; add "Copy path" + "Reveal in file manager"
  items to the folder context menu (reuse the existing `copyPath`/`onReveal`).
- `src/renderer/src/components/VaultTree.test.tsx` — update/extend tests.

**Out of scope (do NOT touch):**
- `src/main/vault.ts` and any IPC — no main-process change; the delete handlers
  already exist and are wired through `App.tsx`. Do NOT add an undo system.
- Drag-and-drop, multi-select, sort/filter — separate plans.
- The existing test that asserts delete fires immediately (`VaultTree.test.tsx`
  around the delete case) MUST be updated to expect the confirm-then-delete flow,
  not deleted wholesale.

## Steps

1. **Confirmation dialog.** Add a `<Dialog>` (controlled by local state holding
   the pending delete target, e.g. `{ kind: 'plan' | 'folder'; path: string;
   title: string } | null`). The danger menu items set this state instead of
   calling `onDelete` directly. The dialog body warns clearly — for folders,
   explicitly state that **all plans inside will be deleted**. The confirm button
   (`<Button variant="..." >` with danger styling consistent with the existing
   `danger` menu item) calls the real `onDelete`/`onDeleteFolder` then clears the
   state; Cancel just clears it. Close-on-escape/overlay must cancel safely.
2. **Folder menu parity.** In the folder context menu, add "Copy path" and
   "Reveal in file manager" items mirroring the plan menu (same icons:
   `PasteClipboard`, `Folder`; reuse `copyPath(node.path)` and `onReveal(node.path)`).
   Keep the "Copied" transient label behavior consistent with the plan menu.
3. **Tests.** In `VaultTree.test.tsx`:
   - Clicking plan "Delete" opens the dialog and does NOT call `onDelete` yet;
     confirming calls `onDelete(path)` once; cancelling never calls it.
   - Same for folder delete via `onDeleteFolder`.
   - Folder "Copy path" triggers the clipboard path copy; folder "Reveal in file
     manager" calls `onReveal(node.path)`.
   Follow the existing testing-library patterns already in the file (render with
   the same props, use `userEvent`).

## Verification (from the worktree root)

```
pnpm install        # first run only
pnpm typecheck
pnpm test
pnpm build
```

## Done criteria

- Deleting a plan or folder shows a confirmation dialog; the destructive action
  only runs on explicit confirm.
- Folder context menu has working "Copy path" and "Reveal in file manager".
- `pnpm typecheck && pnpm test && pnpm build` all green, with updated tests
  reflecting the confirm flow.

## STOP conditions

- If `Dialog.tsx` cannot be controlled the way you need (no controlled `open`
  prop), STOP and report — do not introduce a second dialog library.

## Maintenance note

When the rail/VaultTree Tailwind migration or a future undo system lands, the
confirm dialog stays — it is orthogonal to styling and to undo.
