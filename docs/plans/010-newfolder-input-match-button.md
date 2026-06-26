# Plan 010: Make the "New folder" inline input match the button's size and position

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat c7dd24c..HEAD -- src/renderer/src/theme/global.css src/renderer/src/components/VaultTree.tsx`
> If either in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: bug (visual / presentational)
- **Planned at**: commit `c7dd24c`, 2026-06-25
- **Result**: DONE. The fix was implemented via the Tailwind migration rather
  than the CSS-class approach the plan described. `d2fa5f8` (`refactor(tree):
  style VaultTree with Tailwind utilities`) replaced `className="rename-input"`
  on the new-folder field with Tailwind margin/font utilities matching the
  button, and added `size={14}`. `ee13e9b` completed the migration pass.
  Outcome is equivalent to the plan's intent; the CSS class approach was
  superseded by the project's mandatory Tailwind convention. Verified on
  `main` (`pnpm typecheck` clean, `pnpm test` 212 tests pass). README index
  updated in this PR.

## Why this matters

When the user clicks **New folder** at the bottom of the vault tree, the button
is replaced by an inline text field (`<TextField>`) to type the folder name.
That field currently reuses the `.rename-input` class, which is designed for
**inline row renames** (Rename plan / Rename folder) where the input is supposed
to span the full width of the tree row. Applied to the New-folder field, the
result is visually wrong:

- `width:100%` makes it stretch **edge to edge** across the whole tree, far wider
  than the small `+ New folder` button it replaced.
- It has **no margin**, so it sits flush against the tree's left/right edges and
  loses the 10 px top gap — while the button is indented with `margin:10px 8px 0`.
- Its `font-size` is `13px` vs the button's `12px`, so even the height differs.

The user reports this as "looks weird, it does not match the gaps … It should
have the same size as the button and be exactly there as well." The fix is a
dedicated CSS class for this one input that mirrors the `.newfolder` button's
box (same margin/indent, same height/padding/font, content-hugging width) so the
field looks like the button transformed in place.

## Current state

### File roles

| File                                        | Role                                                                                                                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/renderer/src/components/VaultTree.tsx` | Renders the **New folder** button and its inline `<TextField>` (lines 388–406). **In scope** — one `className` swap + one `size` prop on the new-folder field only. |
| `src/renderer/src/theme/global.css`         | Hand-written, **unlayered** CSS (the visual source of truth). **In scope** — add one new rule.                                                                      |
| `src/renderer/src/ui/TextField.tsx`         | Shared `<TextField>`; forwards `className` via `cn` (tailwind-merge) onto a base Tailwind class string. Out of scope — do not touch.                                |
| `src/renderer/src/theme/tailwind.css`       | Puts Tailwind utilities in `layer(utilities)`. Out of scope — leave the cascade-layer setup as-is.                                                                  |

### Why `.rename-input` is wrong for this field (read before editing)

The new-folder field currently shares the inline-rename class —
`src/renderer/src/components/VaultTree.tsx:388-400`:

```tsx
{
  newFolder ? (
    <TextField
      className="rename-input"
      autoFocus
      placeholder="Folder name"
      value={newFolderText}
      onChange={(e) => setNewFolderText(e.target.value)}
      onBlur={commitNewFolder}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commitNewFolder()
        if (e.key === 'Escape') setNewFolder(false)
      }}
    />
  ) : (
    <Button
      type="button"
      variant="ghost"
      className="newfolder"
      aria-label="New folder"
      onClick={() => setNewFolder(true)}
    >
      <Plus width={14} height={14} aria-hidden />
      New folder
    </Button>
  )
}
```

The `.rename-input` rule (`src/renderer/src/theme/global.css:194-195`) is built
for full-width row renames:

```css
.rename-input {
  width: 100%;
  font-family: var(--ui);
  font-size: 13px;
  padding: 5px 8px;
  border: 1px solid var(--accent);
  border-radius: 7px;
  background: var(--card);
}
```

The button it replaces has a completely different box —
`src/renderer/src/theme/global.css:196-199`:

```css
.newfolder {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  margin: 10px 8px 0;
  padding: 5px 8px;
  font-size: 12px;
  color: var(--ink-soft);
  background: none;
  border: none;
  border-radius: 7px;
  transition:
    background 0.12s,
    color 0.12s;
}
.newfolder:hover {
  background: var(--hover-bg);
  color: var(--ink);
}
.newfolder svg {
  color: var(--ink-soft);
}
```

So the field must inherit the **button's** margin/indent (`10px 8px 0`), height
(`padding:5px 8px` + `font-size:12px`), and a content-hugging width — not the
full-width, flush, larger-font `.rename-input` treatment.

### Why the fix must live in `global.css` (unlayered)

`<TextField>` (`src/renderer/src/ui/TextField.tsx:11-18`) bakes in Tailwind base
classes including `w-full px-2 py-1 text-[13px]`:

```tsx
        className={cn(
          'w-full rounded-lg border border-accent bg-card px-2 py-1 font-ui text-[13px] text-ink outline-none placeholder:text-ink-soft',
          className
        )}
```

`tailwind.css:6-9` declares `@layer theme, base, components, utilities;` and
imports utilities into `layer(utilities)`. `global.css` is **unlayered**, and
**unlayered CSS always beats layered CSS regardless of specificity.** That is
why the existing `.rename-input` rule (unlayered) successfully overrides the
layered `w-full`/`px-2`/`py-1`/`text-[13px]` today. The new class must also be
unlayered (i.e. a plain rule in `global.css`) for the same reason — do **not**
try to fix this by adding Tailwind classes or editing `TextField.tsx`.

### The other `.rename-input` usages must NOT change

`.rename-input` is correct for the three **inline row** renames (a row rename
should span the full row width). They are out of scope:

- `src/renderer/src/components/VaultTree.tsx:151` — plan rename.
- `src/renderer/src/components/VaultTree.tsx:298` — folder rename (`rename-input folder-rename`).
- `src/renderer/src/components/VaultTree.tsx:334` — new subfolder (inside a folder row).

Only the **root New-folder** field at line 388 gets the new class.

## Commands you will need

This project uses **npm** (lockfile is `package-lock.json`; the older `pnpm`
references in earlier plans are wrong — see `docs/plans/README.md` "Tooling").
Run from the repo root `E:\development\projects\planfold`:

| Purpose   | Command             | Expected on success       |
| --------- | ------------------- | ------------------------- |
| Typecheck | `npm run typecheck` | exit 0, no errors         |
| Tests     | `npm test`          | all pass                  |
| Dev       | `npm run dev`       | app opens, no console err |

## Scope

**In scope** (the only files you should modify):

- `src/renderer/src/components/VaultTree.tsx` — the single `<TextField>` at lines 388–400 (the `newFolder` branch): change its `className` and add a `size` prop.
- `src/renderer/src/theme/global.css` — add one new `.newfolder-input` rule.

**Out of scope** (do NOT touch, even though they look related):

- The three other `.rename-input` fields (`VaultTree.tsx:151`, `:298`, `:334`) — they are full-width row renames by design.
- `src/renderer/src/ui/TextField.tsx` — do not change the base class string or props.
- `tailwind.css` / the cascade-layer architecture.
- The `.newfolder` button rule, its text (`New folder`), `aria-label`, or handler — unchanged.
- Any other rule in `global.css`.

## Git workflow

- Branch: `fix/newfolder-input-match-button`
- Commit style: conventional commits (matches `git log`), e.g.
  `fix(ui): size new-folder inline input to match its button`.
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Add the `.newfolder-input` rule to `global.css`

In `src/renderer/src/theme/global.css`, immediately **after** the existing
`.newfolder svg { ... }` line (currently line 199), add:

```css
.newfolder-input {
  width: fit-content;
  max-width: calc(100% - 16px);
  margin: 10px 8px 0;
  padding: 5px 8px;
  font-family: var(--ui);
  font-size: 12px;
  color: var(--ink);
  border: 1px solid var(--accent);
  border-radius: 7px;
  background: var(--card);
}
```

Why each property maps to the button / the complaint:

- `margin:10px 8px 0` — **identical** to `.newfolder`. This is the "match the
  gaps" / "be exactly there" fix: same 10 px top gap, same 8 px left/right indent.
- `padding:5px 8px` and `font-size:12px` — **identical** to `.newfolder`, so the
  field's height matches the button ("same size as the button").
- `width:fit-content` — hugs the typed text instead of stretching full width
  (overrides the layered `w-full` baked into `<TextField>`, because this rule is
  unlayered). With the `size={14}` prop added in Step 2, the **empty** field's
  intrinsic width matches the button, and it grows as the user types.
- `max-width:calc(100% - 16px)` — clamps growth so a long folder name can never
  overflow the tree (the `16px` accounts for the `8px` side margins).
- `border:1px solid var(--accent)` + `background:var(--card)` + `color:var(--ink)`
  - `font-family:var(--ui)` + `border-radius:7px` — mirror `.rename-input` so it
    still reads as an editable field (accent border, card fill) while sharing the
    button's 7 px corner radius.

**Verify**: `npm run typecheck` → exit 0 (CSS-only so far; confirms the build
chain is healthy).

### Step 2: Point the new-folder field at the new class

In `src/renderer/src/components/VaultTree.tsx`, edit only the `<TextField>` in
the `newFolder` branch (lines 388–400). Change `className="rename-input"` to
`className="newfolder-input"` and add `size={14}`:

```tsx
      {newFolder ? (
        <TextField
          className="newfolder-input"
          size={14}
          autoFocus
          placeholder="Folder name"
          value={newFolderText}
          onChange={(e) => setNewFolderText(e.target.value)}
          onBlur={commitNewFolder}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitNewFolder()
            if (e.key === 'Escape') setNewFolder(false)
          }}
        />
      ) : (
```

Leave the `placeholder="Folder name"`, `value`, `onChange`, `onBlur`,
`onKeyDown`, and `autoFocus` exactly as they are. Do **not** add a `width` style
or any Tailwind width utility (it would lose to / fight the layer cascade; the
unlayered `.newfolder-input` rule is the single source of truth for sizing).

The `size={14}` prop sets the `<input>` intrinsic character width so that, with
`width:fit-content`, the empty field (showing placeholder "Folder name") is
approximately the same width as the `+ New folder` button. If manual verification
(Step 3) shows it visibly wider/narrower than the button, tune `size` down/up by
1–2 (e.g. `size={12}` or `size={16}`) — that is the only knob to touch.

**Verify**: `npm run typecheck` → exit 0.

## Test plan

No new automated tests. This is a presentational sizing change; the project has
no CSS/visual-regression harness, and the existing component test already
exercises the field by **placeholder** and **behavior**, neither of which this
change touches:

- `src/renderer/src/components/VaultTree.test.tsx:130` — clicks the button via
  `getByRole('button', { name: 'New folder' })` (button label unchanged).
- `src/renderer/src/components/VaultTree.test.tsx:131` — finds the field via
  `getByPlaceholderText('Folder name')` (placeholder unchanged), types `Ideas`,
  presses Enter, and asserts `onNewFolder` was called with `'Ideas'`.

Changing `className` and adding `size` does not affect either query.

**Verify**: `npm test` → all pass, same test count as before.

**Manual verification** (the real done criterion) — run `npm run dev`:

1. Click **New folder** at the bottom of the tree.
   - The input appears **in place of** the button: same 8 px left indent, same
     ~10 px top gap. It does **not** jump to a different position or go flush to
     the edges.
   - Its height matches the button (same padding/font).
   - Its width is close to the button (content-hugging), **not** full tree width.
2. Type a long folder name — the field grows with the text up to the tree width,
   never overflowing horizontally.
3. Press **Enter** → the folder is created and the field disappears (behavior
   unchanged). Press **Escape** → the field closes without creating (unchanged).
4. Rename a plan / folder via the row context menu (the `.rename-input` fields)
   → those still span the full row width (regression check — they must not have
   changed).

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `.newfolder-input` rule exists in `src/renderer/src/theme/global.css` with
      `margin:10px 8px 0`, `padding:5px 8px`, `font-size:12px`, `width:fit-content`.
- [ ] The new-folder `<TextField>` (`VaultTree.tsx` ~line 388) uses
      `className="newfolder-input"` and `size={14}`; its other props are unchanged.
- [ ] The three other `.rename-input` usages (`VaultTree.tsx:151`, `:298`,
      `:334`) are untouched and still read `className="rename-input…"`.
- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` passes with the same test count as before.
- [ ] Manual check confirms the field sits at the button's position with a
      button-sized width (not full-width, not flush to the edges).
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- When you open `global.css`, there is no `.newfolder` rule at roughly lines
  196–199, or no `.rename-input` rule at roughly 194–195 (the file has drifted
  past commit `c7dd24c`). The change depends on those rules existing in roughly
  their documented form.
- When you open `VaultTree.tsx`, the new-folder `<TextField>` is no longer in a
  `newFolder ?` branch at roughly lines 388–400, or it no longer uses
  `className="rename-input"`.
- A step's verification fails twice after a reasonable fix attempt.
- The fix appears to require touching any file outside the two in-scope files.

## Maintenance notes

- The `.rename-input` class is intentionally **dual-purpose-don't**: it is the
  correct full-width treatment for inline **row** renames (plan / folder /
  subfolder), which replace a full-width row. The root **New folder** field is
  the only inline field that replaces a small inline-flex button rather than a
  row, so it alone needs `.newfolder-input`. If a future inline field replaces a
  button instead of a row, give it a button-matching class too — do **not** reuse
  `.rename-input` for button-replacing fields.
- If the `.newfolder` button's margin/padding/font ever changes, update
  `.newfolder-input` to match — they are meant to be the same box. Keep them in
  the same block of `global.css` (adjacent rules) so the pairing is obvious.
- The width mechanic (`width:fit-content` + a `size` prop + `max-width`) is the
  robust, fully-supported way to make an `<input>` hug its content in Electron's
  Chromium. `field-sizing: content` would be a simpler future replacement once
  the project's Electron baseline ships Chromium ≥ 123; if adopted, the `size`
  prop becomes unnecessary. Do not introduce `field-sizing` today without
  confirming the shipped Chromium version.
- Root cause reminder: `global.css` is unlayered and beats Tailwind's
  `layer(utilities)` (see Plan 001). Sizing/styling for `.newfolder*` elements
  must stay in `global.css`; Tailwind utilities on these elements will silently
  lose the cascade.
