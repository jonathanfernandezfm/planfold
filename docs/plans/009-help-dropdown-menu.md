# Plan 009: Add the Help dropdown menu to the nav-rail Help button

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat 5a1025e -- src/renderer/src/App.tsx src/renderer/src/theme/global.css src/renderer/src/App.test.tsx src/renderer/src/ui/DropdownMenu.tsx src/renderer/src/ui/Button.tsx`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts below against the live code before proceeding; on a
> material mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW
- **Depends on**: plan 005 (`docs/plans/005-nav-settings-help-buttons.md`, DONE) — it created the inert Help button this plan wraps.
- **Category**: feature (UI scaffolding)
- **Planned at**: commit `5a1025e`, 2026-06-25 (re-verified at `c7dd24c` — drift since 5a1025e is non-overlapping: per-block Ask-AI CSS appended at `global.css` EOF + an unrelated `onSetStatus` prop in `App.tsx`; the rail-footer / Help-button regions excerpted below are unchanged)

## Why this matters

Plan 005 shipped two **inert** icon buttons (Settings + Help) pinned to the
bottom of the nav rail, with no behavior. This plan adds the first bit of
behavior to the **Help** button: clicking it opens a small dropdown that pops
**upward** from the bottom-left of the app, containing three menu items
("Keyboard shortcuts", "Documentation", "Feedback") and a version footer
("Planfold v…").

Per the user's explicit instruction, **the three menu items do nothing yet** —
this is UI scaffolding only. The deliverable is a correctly-styled, accessible,
theme-aware dropdown that looks like it belongs in the app, with the version
displayed as a non-interactive footer. Wiring the items (a shortcuts dialog,
`shell.openExternal` for docs/feedback, etc.) is deferred to a later plan and
explicitly out of scope here.

## Current state

### File roles

| File                                       | Role                                                                                                                                                                                                                                                                                       |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/renderer/src/App.tsx`                 | Renders the rail footer with the Settings + Help buttons. **In scope** — wrap the Help button in a `DropdownMenu` and import the version.                                                                                                                                                  |
| `src/renderer/src/theme/global.css`        | Design tokens + hand-written CSS, **unlayered** (see cascade note below). **In scope** — add ONE open-state rule for the trigger.                                                                                                                                                          |
| `src/renderer/src/App.test.tsx`            | Existing App tests; mocks `VaultTree`. **In scope** — add one test for the Help menu.                                                                                                                                                                                                      |
| `src/renderer/src/version.ts`              | Does not exist yet. **In scope (create)** — single source for the app version string.                                                                                                                                                                                                      |
| `src/renderer/src/ui/DropdownMenu.tsx`     | Radix `@radix-ui/react-dropdown-menu` wrapper. Exports `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`, `DropdownMenuSeparator`. **Out of scope — do not modify; only import from it.** It already forwards `side`/`align`/`sideOffset` via props spread. |
| `src/renderer/src/ui/Button.tsx`           | `forwardRef`-based button using Radix `Primitive.button`; safe to use as a Radix `asChild` trigger. **Out of scope.**                                                                                                                                                                      |
| `src/renderer/src/components/Composer.tsx` | Already uses the exact `DropdownMenuTrigger asChild` + `Button` pattern this plan mirrors — read it as the exemplar. **Out of scope.**                                                                                                                                                     |

### Current Help button — `src/renderer/src/App.tsx:285-306`

The rail footer contains the Settings button (untouched by this plan) and the
Help button (wrapped by this plan):

```tsx
<div className="rail-footer">
  <Button
    type="button"
    variant="ghost"
    size="icon"
    className="rail-foot-btn"
    aria-label="Settings"
    title="Settings"
  >
    <Settings width={16} height={16} aria-hidden />
  </Button>
  <Button
    type="button"
    variant="ghost"
    size="icon"
    className="rail-foot-btn"
    aria-label="Help"
    title="Help"
  >
    <HelpCircle width={16} height={16} aria-hidden />
  </Button>
</div>
```

### Current imports — `src/renderer/src/App.tsx:11-12`

```tsx
import { Button } from '@ui'
import { Plus, Settings, HelpCircle } from 'iconoir-react'
```

`@ui` is a path alias (`tsconfig.web.json:17`) for
`src/renderer/src/ui/index.ts`, which re-exports everything from
`DropdownMenu.tsx` (see `ui/index.ts:6`). So `DropdownMenu`, `DropdownMenuTrigger`,
`DropdownMenuContent`, `DropdownMenuItem`, `DropdownMenuSeparator` are all
importable from `@ui` with no new alias.

### Current rail-footer CSS — `src/renderer/src/theme/global.css:41-46`

```css
.rail-footer {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 6px;
  padding: 8px 4px 2px;
  border-top: 1px solid var(--line);
}
.rail-foot-btn {
  all: unset;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  color: var(--ink-soft);
  transition:
    background 0.12s,
    color 0.12s;
}
.rail-foot-btn:hover {
  background: var(--hover-bg);
  color: var(--ink);
}
.rail-foot-btn svg {
  color: inherit;
}
```

There is currently **no open/active state** for `.rail-foot-btn`. Without one,
clicking the Help button to open the menu shows no visual feedback that the
button is "active/open" — Step 4 adds a single rule to fix that.

### The proven dropdown pattern to mirror — `src/renderer/src/components/Composer.tsx:107-124`

```tsx
<DropdownMenu>
  <DropdownMenuTrigger asChild>
    <Button variant="ghost" size="sm">
      {modelLabel(model)} <span className="ctl-caret">▾</span>
    </Button>
  </DropdownMenuTrigger>
  <DropdownMenuContent>
    {MODELS.map((m) => (
      <DropdownMenuItem key={m.id} active={m.id === model} onSelect={() => setModel(m.id)}>
        {m.label}
      </DropdownMenuItem>
    ))}
  </DropdownMenuContent>
</DropdownMenu>
```

Note `DropdownMenuTrigger asChild` wraps a `<Button>`. `Button` uses `forwardRef`
and spreads `{...props}` onto Radix `Primitive.button` (`ui/Button.tsx:29-41`),
which is exactly what Radix `asChild` requires (it merges its trigger props —
`aria-haspopup`, `aria-expanded`, `data-state`, and the ref — onto the child).

### `DropdownMenuContent` API — `src/renderer/src/ui/DropdownMenu.tsx:8-27`

```tsx
export function DropdownMenuContent({ className, align = 'start', sideOffset = 8, ...props })
```

It destructures `align` and `sideOffset` (with defaults) and passes them to
`RD.Content`; everything else (including `side`) flows through `...props` to
`RD.Content`. So `<DropdownMenuContent side="top" align="start" sideOffset={6}>`
opens the menu **above** the trigger, left-aligned — which is what we want for a
button at the bottom of the rail. (Radix collision detection will flip it to
`bottom` only if there is no room above, which won't happen for a bottom rail
button in normal windows.)

### Cascade-layer gotcha (read before styling)

`global.css` is **unlayered**; Tailwind utilities live in `layer(utilities)`.
**Unlayered CSS beats layered CSS regardless of specificity.** This is why
`.rail-foot-btn { all:unset }` wins over the `Button` ghost-variant Tailwind
classes. Consequences for this plan:

- The Help button's appearance stays driven by the unlayered `.rail-foot-btn`
  rule (do NOT try to restyle the trigger with Tailwind utilities — they'd lose).
- The version footer `<div>` lives **inside** `DropdownMenuContent` and has no
  pre-existing unlayered rule, so Tailwind utilities work normally for it. The
  items in `DropdownMenuItem` are styled the same way (Tailwind utilities inside
  the component). Match that.

### Theme-awareness gotcha (read before choosing a color utility)

Tailwind v4 `@theme` color tokens (`src/renderer/src/theme/tailwind.css:11-21`)
are **static hex values**, NOT `var(--token)` references. Dark mode
(`global.css:283`, `html[data-theme="dark"]`) redefines the CSS custom
properties (`--ink-soft`, `--hover-bg`, …) but **not** the `--color-*` theme
tokens. So:

- `text-ink-soft` (utility) → always `#6b655c` (light-mode value) → **wrong in dark mode**.
- `text-[var(--ink-soft)]` (arbitrary value) → follows the theme → **correct**.

This is the same reason `DropdownMenuItem` uses `bg-[var(--hover-bg)]` (not
`bg-hover-bg`) for its highlight. **Use `text-[var(--ink-soft)]` for the version
footer.**

### Version source — there is none yet

There is **no** version IPC, no `app.getVersion()` exposure, no `openExternal`,
and no build-time version injection in `electron.vite.config.ts`. The app
version (`0.0.1`) currently lives only in `package.json`. This plan introduces a
single tiny renderer module (`src/renderer/src/version.ts`) as the version
source, so the footer has a real, greppable value rather than an inline literal.

## Commands you will need

This project uses **npm** (lockfile `package-lock.json`). Run from the repo
root `E:\development\projects\planfold`.

| Purpose   | Command             | Expected on success                                       |
| --------- | ------------------- | --------------------------------------------------------- |
| Typecheck | `npm run typecheck` | exit 0, no errors                                         |
| Tests     | `npm test`          | all pass, **+1** test vs. before (the new Help-menu test) |
| Build     | `npm run build`     | completes, no errors                                      |
| Dev       | `npm run dev`       | app opens, no console errors                              |

## Scope

**In scope** (the only files you may modify):

- `src/renderer/src/version.ts` — **create**. Version source module.
- `src/renderer/src/App.tsx` — add DropdownMenu imports + version import; wrap the Help button in a `DropdownMenu` with items + separator + version footer.
- `src/renderer/src/theme/global.css` — add **one** rule: `.rail-foot-btn[data-state="open"]`.
- `src/renderer/src/App.test.tsx` — add **one** test for the Help menu.
- `docs/plans/README.md` — update this plan's status row when done.

**Out of scope** (do NOT touch, even though they look related):

- `src/renderer/src/ui/DropdownMenu.tsx`, `ui/Button.tsx`, `ui/index.ts` — already support everything needed.
- `src/renderer/src/components/Composer.tsx`, `VaultTree.tsx`, `WorkspaceHeader.tsx`, etc.
- The **Settings** button — leave it exactly as plan 005 left it (inert, no menu).
- **Any behavior behind the menu items.** Do NOT add `onSelect` handlers, a shortcuts dialog, `shell.openExternal`, IPC, preload, or main-process code. The items are visual only.
- `electron.vite.config.ts`, `tsconfig*.json`, `package.json`.

## Git workflow

- Branch: `feat/help-dropdown-menu`
- Commit style: conventional commits (matches `git log`), e.g.
  `feat(nav): add Help dropdown menu with version footer`.
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Create the version module `src/renderer/src/version.ts`

Create the file with this exact content:

```ts
import pkg from '../../../package.json'

export const APP_VERSION: string = pkg.version
```

Why: this reads `version` straight from `package.json` via Vite's native JSON
import, so it never drifts. `../../../package.json` is correct: from
`src/renderer/src/version.ts`, three `../` reach the repo root
(`src/renderer/src` → `src/renderer` → `src` → root).

**Verify**: `npm run typecheck` → exit 0.

**If typecheck fails** on the JSON import (e.g. "Cannot find module
'../../../package.json'" or a `resolveJsonModule` error), **STOP and apply the
documented fallback** rather than improvising: replace the file's contents with
the plain constant form

```ts
export const APP_VERSION = '0.0.1'
```

then re-run `npm run typecheck` (it must pass) and continue. Note in your
final report which form you used, so the drift-prevention maintenance note can
be updated. (Under TS 5.5 + `moduleResolution: "Bundler"` the JSON import is
expected to work; the fallback exists only as an escape hatch.)

### Step 2: Add imports to `src/renderer/src/App.tsx`

Change `src/renderer/src/App.tsx:11-12` from:

```tsx
import { Button } from '@ui'
import { Plus, Settings, HelpCircle } from 'iconoir-react'
```

to:

```tsx
import {
  Button,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator
} from '@ui'
import { Plus, Settings, HelpCircle } from 'iconoir-react'
import { APP_VERSION } from './version'
```

**Verify**: `npm run typecheck` → exit 0 (confirms all five DropdownMenu names
resolve from `@ui` and `APP_VERSION` resolves from `./version`).

### Step 3: Wrap the Help button in a `DropdownMenu`

In `src/renderer/src/App.tsx`, replace the **Help button only** (the second
`<Button>` inside `<div className="rail-footer">`, currently lines 296–305).
Leave the **Settings** button (the first `<Button>`, lines 286–295) completely
untouched.

Replace this block:

```tsx
<Button
  type="button"
  variant="ghost"
  size="icon"
  className="rail-foot-btn"
  aria-label="Help"
  title="Help"
>
  <HelpCircle width={16} height={16} aria-hidden />
</Button>
```

with this block:

```tsx
<DropdownMenu>
  <DropdownMenuTrigger asChild>
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="rail-foot-btn"
      aria-label="Help"
      title="Help"
    >
      <HelpCircle width={16} height={16} aria-hidden />
    </Button>
  </DropdownMenuTrigger>
  <DropdownMenuContent side="top" align="start" sideOffset={6}>
    <DropdownMenuItem>Keyboard shortcuts</DropdownMenuItem>
    <DropdownMenuItem>Documentation</DropdownMenuItem>
    <DropdownMenuItem>Feedback</DropdownMenuItem>
    <DropdownMenuSeparator />
    <div className="px-2.5 pt-1 text-[11px] text-[var(--ink-soft)]">Planfold v{APP_VERSION}</div>
  </DropdownMenuContent>
</DropdownMenu>
```

Notes for the executor:

- **Do not add `onSelect` to any item.** Each `DropdownMenuItem` with no
  `onSelect` still closes the menu on click (Radix default) and otherwise does
  nothing — which is exactly the "does nothing for now" requirement. Do not add
  `console.log`, `alert`, `disabled`, or a placeholder handler.
- `side="top" align="start" sideOffset={6}` makes the menu open **upward**,
  left-aligned to the button, with a 6px gap. (`side` is forwarded via the
  component's `...props`; see "Current state".)
- The version `<div>` is a plain div, not a `DropdownMenuItem`, so it is
  **non-interactive** (not in the keyboard roving order). That is intentional.
- `text-[var(--ink-soft)]` is used (not `text-ink-soft`) so the footer follows
  the dark theme — see the theme-awareness gotcha above.
- Keep `aria-label="Help"` and `title="Help"` on the button. Radix will also add
  `aria-haspopup="menu"` and `aria-expanded` automatically via `asChild`.

**Verify**: `npm run typecheck` → exit 0.

### Step 4: Add the trigger's open-state CSS in `global.css`

In `src/renderer/src/theme/global.css`, immediately **after** the existing rule
`.rail-foot-btn svg { color:inherit; }` (currently line 46), add this single
rule:

```css
.rail-foot-btn[data-state='open'] {
  background: var(--hover-bg);
  color: var(--ink);
}
```

Why: when the menu is open, Radix sets `data-state="open"` on the trigger
element (merged onto the `<Button>` via `asChild`). Without this rule the Help
button shows no "active/open" feedback while the menu is open. The rule reuses
the same `var(--hover-bg)` / `var(--ink)` pair as `:hover` and the rest of the
app's chrome, so it stays theme-correct.

**Verify**: `npm run typecheck` → exit 0 (CSS-only change; confirms the build
chain is still healthy).

### Step 5: Add a test for the Help menu in `src/renderer/src/App.test.tsx`

5a. Add the `userEvent` import. The existing first import line is:

```tsx
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
```

Immediately **after** that line, add:

```tsx
import userEvent from '@testing-library/user-event'
```

(`@testing-library/user-event` is already a devDependency and is the proven way
to drive Radix menus in this repo — see `ui/DropdownMenu.test.tsx:3`. `fireEvent.click`
is not enough to open a Radix dropdown in jsdom; `userEvent` is required.)

5b. Add this test as the **last** `it(...)` inside the existing
`describe('App', …)` block, after the test that ends at line 114
(`'navigating to another plan during generation does not cancel it'`):

```tsx
it('opens the Help menu showing the version and the inert items', async () => {
  const user = userEvent.setup()
  render(<App />)
  // Wait until the vault has loaded and the rail (incl. footer) is rendered.
  await screen.findByRole('button', { name: 'Plan A todo' })
  await user.click(screen.getByRole('button', { name: 'Help' }))
  expect(await screen.findByRole('menuitem', { name: 'Keyboard shortcuts' })).toBeInTheDocument()
  expect(screen.getByRole('menuitem', { name: 'Documentation' })).toBeInTheDocument()
  expect(screen.getByRole('menuitem', { name: 'Feedback' })).toBeInTheDocument()
  expect(screen.getByText(/Planfold v/)).toBeInTheDocument()
})
```

Notes for the executor:

- The rail (and thus the Help button) only renders once `vaultDir` is set by
  the `useEffect` that calls `window.planfold.getVault()`. The mocked API
  (lines 40–69) resolves `getVault` to `'/v'`, so waiting for the `Plan A todo`
  button (rendered by the mocked `VaultTree`) guarantees the rail footer is
  present before we click Help.
- `findByRole('menuitem', …)` queries the whole document, which includes the
  Radix portal content appended to `<body>` — that's why it finds the menu items.
- `getByText(/Planfold v/)` matches the version footer (e.g. "Planfold v0.0.1").
  Do not hard-code the version in the matcher; the regex matches any version.

**Verify**: `npm test` → all pass, with **exactly one more** passing test than
before your change (4 tests in `App.test.tsx` instead of 3, plus the rest of the
suite unchanged).

### Step 6: Full verification

Run, in order:

```
npm run typecheck
npm test
npm run build
```

All three must succeed. `npm test` must show the new `App > opens the Help menu…`
test passing and no previously-passing test failing.

## Test plan

- **New test**: `App.test.tsx` → "opens the Help menu showing the version and
  the inert items" (Step 5b). Covers: the trigger opens the menu, all three
  items render by accessible name, and the version footer renders.
- **Structural pattern**: model after `src/renderer/src/ui/DropdownMenu.test.tsx`
  (uses `userEvent.setup()` + `user.click` on the trigger, then
  `findByRole('menuitem', { name: … })`).
- **Regression check**: the three existing `App` tests must stay green. They
  render `<App />` and query buttons by accessible name; adding a
  `DropdownMenuTrigger` around the Help button does not change the Help
  button's accessible name (still "Help"), so no existing query collides.
- **Verification**: `npm test` → all pass, +1 test vs. before.

## Done criteria

Machine-checkable / observable. ALL must hold:

- [ ] `src/renderer/src/version.ts` exists and exports `APP_VERSION` (JSON-import form, or the constant fallback per Step 1's escape hatch).
- [ ] `src/renderer/src/App.tsx` imports `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`, `DropdownMenuSeparator` from `@ui`, and `APP_VERSION` from `./version`.
- [ ] The Help `<Button>` (aria-label "Help") is wrapped in `<DropdownMenuTrigger asChild>` inside a `<DropdownMenu>`, with a `<DropdownMenuContent side="top" align="start" sideOffset={6}>` containing three `<DropdownMenuItem>`s (exact text: "Keyboard shortcuts", "Documentation", "Feedback"), a `<DropdownMenuSeparator>`, and a version `<div>` reading `Planfold v{APP_VERSION}` with `text-[var(--ink-soft)]`.
- [ ] No `onSelect` (or other handler) is attached to any of the three items.
- [ ] The Settings `<Button>` (aria-label "Settings") is unchanged from plan 005.
- [ ] `global.css` contains exactly one new rule: `.rail-foot-btn[data-state="open"] { background:var(--hover-bg); color:var(--ink); }`.
- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` passes with **+1** test vs. before (the new "opens the Help menu…" test).
- [ ] `npm run build` completes without errors.
- [ ] Manual check (`npm run dev`): clicking Help opens a menu **above** the button, left-aligned, with the three items + a thin divider + "Planfold v0.0.1" footer; the Help button shows the hover/open fill while the menu is open; clicking an item closes the menu and does nothing else; toggling dark mode recolors the footer text and the menu correctly; the Settings button is unchanged and still does nothing.
- [ ] Only `version.ts`, `App.tsx`, `global.css`, `App.test.tsx`, and `docs/plans/README.md` are modified (`git status`).
- [ ] `docs/plans/README.md` status row for Plan 009 updated.

## STOP conditions

Stop and report back (do not improvise) if:

- The code at the locations in "Current state" doesn't match the excerpts (the
  codebase has drifted since `5a1025e`) — in particular if the Help button is no
  longer a `<Button className="rail-foot-btn" aria-label="Help">` inside
  `<div className="rail-footer">`, or if the `.rail-foot-btn` CSS rules have moved.
- Step 1's `npm run typecheck` fails on the JSON import AND the documented
  constant fallback also fails (extremely unlikely) — report the exact error.
- Any of `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`,
  `DropdownMenuItem`, `DropdownMenuSeparator` is **not** exported from `@ui`
  (Step 2 typecheck fails with a "has no exported member" error). Do not invent
  alternative names; report what `src/renderer/src/ui/DropdownMenu.tsx` actually
  exports.
- The new menu test (Step 5b) fails to open the menu in jsdom after one fix
  attempt (e.g. `findByRole('menuitem')` times out). This usually means
  `userEvent` wasn't wired correctly — re-check the import and the
  `user.click(...)` target before reporting.
- The work appears to require touching any file outside the in-scope list, or
  wiring real behavior to any menu item.

## Maintenance notes

- **Wiring the items** (the obvious next plan): add `onSelect` handlers to the
  three `DropdownMenuItem`s. "Keyboard shortcuts" will likely open a Radix
  `Dialog` (the repo has `src/renderer/src/ui/Dialog.tsx`); "Documentation" and
  "Feedback" will likely call a new `openExternal` IPC (the preload bridge at
  `src/preload/index.ts` does not yet expose `shell.openExternal` — it will need
  a new channel in `src/shared/ipc.ts` + a main-process handler). Keep the item
  text here stable when you wire them; tests query by these names.
- **Version source**: if Step 1 used the JSON-import form, the footer tracks
  `package.json` automatically — bumping the version there updates the footer.
  If the constant fallback was used, bumping requires editing
  `src/renderer/src/version.ts` by hand. To eliminate the manual sync entirely,
  a future plan could inject the version at build time via `define` in
  `electron.vite.config.ts` (and mirror it into the vitest config so tests see
  it) — deferred here because it touches multiple config files for one string.
- **Open-state styling**: `.rail-foot-btn[data-state="open"]` was added so the
  Help trigger reflects its open state. If the Settings button later gains its
  own menu (it currently has none), it will get the same open-state treatment
  for free because the rule targets the class, not the button.
- **Theme tokens**: the footer uses `text-[var(--ink-soft)]` (arbitrary value)
  rather than the `text-ink-soft` utility, because `@theme` color tokens are
  static hexes that do not follow dark mode (only the `--ink-soft` CSS variable
  is redefined by `html[data-theme="dark"]`). Same root cause as why
  `DropdownMenuItem` uses `bg-[var(--hover-bg)]`. If the `@theme` block is ever
  changed to reference the CSS vars (e.g. `--color-ink-soft: var(--ink-soft)`),
  the utility form would also become theme-aware — but leave the arbitrary-value
  form alone unless you also audit every other `bg-[var(...)]` usage.
- **Upward placement**: `side="top"` relies on the button being at the bottom of
  the rail. If a future change moves rail-footer content higher up, Radix
  collision detection may start flipping the menu to `bottom`; revisit the
  `side` prop at that point.
