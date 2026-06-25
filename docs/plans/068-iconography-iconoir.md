# Plan 068: Replace scattered Unicode glyphs with iconoir icons

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat a8aa705..HEAD -- src/renderer/src/App.tsx src/renderer/src/components/InlineActivity.tsx src/renderer/src/components/WorkspaceHeader.tsx src/renderer/src/components/blocks/ForkBlock.tsx src/renderer/src/components/BlockShell.tsx src/renderer/src/components/SelectionAsk.tsx src/renderer/src/components/VaultTree.tsx src/renderer/src/components/Composer.tsx src/renderer/src/components/settings/SettingsView.tsx src/renderer/src/theme/global.css`
> If any in-scope file changed since this plan was written (plans 063/065/066/067
> will have edited several), compare the "Current state" excerpts against the
> live code before proceeding.

## Status

- **Priority**: P3
- **Effort**: S-M
- **Risk**: LOW
- **Depends on**: none (coordinate sequencing — easiest if landed _after_ 065/066/067 so it sweeps the post-migration JSX once; but it can land first and the migrations then preserve the icons)
- **Category**: refactor / design-cohesion
- **Planned at**: commit `a8aa705`, 2026-06-25

## Why this matters

The app uses `iconoir-react` for its icons (Plus, Settings, Folder, Page,
NavArrowRight, HelpCircle, SunLight, ArrowLeft, …) — **except** where a handful
of Unicode glyphs are pasted into JSX as text: `○`/`◑` (theme toggle), `✦`
(the AI "spark" used by Ask-AI, InlineActivity, ForkBlock), `▾`/`▸` (activity
chevron and dropdown carets), `⎇` (branch), `✓` (status check). These render
inconsistently across font stacks, can't be sized/colored with the icon utilities,
and break the visual cohesion. This plan replaces every decorative glyph with the
matching iconoir component (sized/colored consistently, `aria-hidden`), so the whole
UI shares one iconography. Pure visual refactor — no behavior changes.

## Current state

iconoir-react version installed: **7.11.1**. Verify by running:
`node -e "console.log(require('./node_modules/iconoir-react/package.json').version)"`

Confirmed icon names for this version (verified against the installed package):

| Glyph                               | iconoir component | Size                               | Notes                                  |
| ----------------------------------- | ----------------- | ---------------------------------- | -------------------------------------- |
| `○` (theme=dark, click→light)       | `SunLight`        | 16×16                              | already imported in `SettingsView.tsx` |
| `◑` (theme=light, click→dark)       | `HalfMoon`        | 16×16                              | shows current dark mode                |
| `✦` (AI spark)                      | `Spark`           | 14×14 inline / 12×12 in tight rows | accent-colored where glyph was accent  |
| `▾` (chevron open / dropdown caret) | `NavArrowDown`    | 14×14 activity / 10×10 ctl-caret   |                                        |
| `▸` (chevron closed)                | `NavArrowRight`   | 14×14                              | already imported in `VaultTree.tsx`    |
| `⎇` (branch)                        | `GitBranch`       | 13×13                              |                                        |
| `✓` (status check)                  | `Check`           | 12×12                              | keep the `opacity`                     |

> **Note**: `Moon` and `Branches` do NOT exist in v7.11.1; `HalfMoon` and `GitBranch` are the correct names. If you encounter a different installed version, run:
> `node -e "const ic=require('./node_modules/iconoir-react'); ['HalfMoon','GitBranch','Spark','NavArrowDown','Check'].forEach(n=>console.log(n, n in ic))"` and resolve any MISSING name before proceeding.

The glyph sites (confirm against live code after drift check):

- **Theme toggle** — `src/renderer/src/App.tsx:290`:

  ```tsx
  {
    theme === 'dark' ? '○' : '◑'
  }
  ```

  File imports: `import { Plus, Settings, HelpCircle, ShortcutSquare, Book, ChatLines, ClockRotateRight, ArrowUpRight } from 'iconoir-react'` (line 18)

- **InlineActivity spark + chevron** — `src/renderer/src/components/InlineActivity.tsx:21,23`:

  ```tsx
  <span className="ia-spark">✦</span>
  …
  <span className="ia-chevron">{open ? '▾' : '▸'}</span>
  ```

  No current iconoir import.

- **WorkspaceHeader branch chip** — `src/renderer/src/components/WorkspaceHeader.tsx:75`:

  ```tsx
  {
    meta.branch && <span className="chip">⎇ {meta.branch}</span>
  }
  ```

  No current iconoir import.

- **ForkBlock "why"** — `src/renderer/src/components/blocks/ForkBlock.tsx:40`:

  ```tsx
  {
    why && <div className="fork-why">✦ {why}</div>
  }
  ```

  No current iconoir import.

- **BlockShell trigger** — `src/renderer/src/components/BlockShell.tsx:21`:

  ```tsx
  <button type="button" className="block-ask-btn" aria-label="Ask AI to change this section">
    ✦ Ask AI
  </button>
  ```

  No current iconoir import.

- **SelectionAsk trigger** — `src/renderer/src/components/SelectionAsk.tsx:52`:

  ```tsx
  <button type="button" className="sel-ask-btn" aria-label="Ask AI to change selection">
    ✦
  </button>
  ```

  No current iconoir import.

- **Composer model/effort dropdowns** — `src/renderer/src/components/Composer.tsx:92,110`:

  ```tsx
  {modelLabel(model)} <span className="ctl-caret">▾</span>
  …
  think: {effort} <span className="ctl-caret">▾</span>
  ```

  No current iconoir import.

- **SettingsView model dropdown** — `src/renderer/src/components/settings/SettingsView.tsx:189`:

  ```tsx
  {
    modelLabel(settings.defaultModel)
  }
  ;<span className="ctl-caret">▾</span>
  ```

  File already imports `SunLight` from `iconoir-react` (line 3).

- **VaultTree status "selected" check** — `src/renderer/src/components/VaultTree.tsx:256`:

  ```tsx
  {
    e.status === s.value && (
      <span aria-hidden style={{ opacity: 0.6 }}>
        ✓
      </span>
    )
  }
  ```

  File imports: `import { Folder, Page, NavArrowRight, MoreHoriz, Plus } from 'iconoir-react'` (line 18)

- **CSS rules affected** — `src/renderer/src/theme/global.css`:
  - Line 219: `.ctl-caret { font-size:9px; opacity:.6; }` — `font-size` does not apply to SVG components; remove it, keep `opacity:.6`
  - Line 284: `.theme-toggle { all:unset; cursor:pointer; font-size:14px; color:var(--ink-soft); margin-left:auto; padding:2px 0; line-height:1; }` — `font-size:14px` does not apply to SVG components; remove it. Also add `display:inline-flex; align-items:center;` so the button sizes to the icon.

## Commands you will need

| Purpose     | Command                                         | Expected on success |
| ----------- | ----------------------------------------------- | ------------------- |
| Typecheck   | `npm run typecheck`                             | exit 0, no errors   |
| Tests       | `npm test`                                      | all pass            |
| Build       | `npm run build`                                 | exit 0              |
| Glyph audit | `rg -n "✦\|⎇\|▾\|▸\|○\|◑\|✓" src/renderer/src/` | confirm removal     |

Run from the repo root `E:\development\projects\planfold`.

## Scope

**In scope** (the only files you should modify):

- `src/renderer/src/App.tsx` — theme toggle
- `src/renderer/src/components/InlineActivity.tsx` — spark + chevron
- `src/renderer/src/components/WorkspaceHeader.tsx` — branch chip
- `src/renderer/src/components/blocks/ForkBlock.tsx` — why spark
- `src/renderer/src/components/BlockShell.tsx` — Ask-AI trigger spark
- `src/renderer/src/components/SelectionAsk.tsx` — Ask-AI trigger spark
- `src/renderer/src/components/Composer.tsx` — ctl-caret `▾` (two instances)
- `src/renderer/src/components/settings/SettingsView.tsx` — ctl-caret `▾`
- `src/renderer/src/components/VaultTree.tsx` — status check `✓`
- `src/renderer/src/theme/global.css` — remove dead `font-size` from `.ctl-caret` and `.theme-toggle`

**Out of scope** (do NOT touch, even though they look related):

- The CSS `::before` status dot (`.rstat::before`) — that is a CSS shape, not a glyph; leave it.
- The blinking `cursor` CSS `@keyframes` — not a glyph.
- Any color value, className, or behavior. No className migrations (that's 065-067).
- The `×` remove buttons in `Composer.tsx` and `SettingsView.tsx` — out of scope; keep as-is.
- Any file not listed above.

## Git workflow

- Branch: `advisor/068-iconography`
- Commit per logical group. Conventional messages:
  - `refactor(ui): replace theme-toggle glyphs with iconoir SunLight/HalfMoon`
  - `refactor(ui): replace spark/chevron/branch/check glyphs with iconoir icons`
  - `style(ui): remove dead font-size from .ctl-caret and .theme-toggle`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Theme toggle (`App.tsx`)

Add `SunLight, HalfMoon` to the iconoir import at `App.tsx:18`:

```tsx
import {
  Plus,
  Settings,
  HelpCircle,
  ShortcutSquare,
  Book,
  ChatLines,
  ClockRotateRight,
  ArrowUpRight,
  SunLight,
  HalfMoon
} from 'iconoir-react'
```

Replace `App.tsx:290`:

```tsx
{
  theme === 'dark' ? (
    <HalfMoon width={16} height={16} aria-hidden />
  ) : (
    <SunLight width={16} height={16} aria-hidden />
  )
}
```

(Icon reflects the _current_ theme — light theme shows SunLight, dark theme shows HalfMoon.)

**Verify**: `npm run typecheck` → exit 0.

### Step 2: ctl-caret dropdown carets (`Composer.tsx`, `SettingsView.tsx`)

**`Composer.tsx`**: Add an iconoir import (none exists yet) at the top of imports:

```tsx
import { NavArrowDown } from 'iconoir-react'
```

Replace both `<span className="ctl-caret">▾</span>` (lines ~92 and ~110) with:

```tsx
<NavArrowDown className="ctl-caret" width={10} height={10} aria-hidden />
```

Note: the `<span>` wrapper is removed; the icon component itself gets the `ctl-caret` class.

**`SettingsView.tsx`**: Add `NavArrowDown` to the existing iconoir import (line 3):

```tsx
import {
  ArrowLeft,
  Settings,
  SunLight,
  NavArrowDown,
  Cpu,
  Folder,
  Code,
  Puzzle,
  User,
  Flask
} from 'iconoir-react'
```

Replace `<span className="ctl-caret">▾</span>` (line ~189) with:

```tsx
<NavArrowDown className="ctl-caret" width={10} height={10} aria-hidden />
```

**Verify**: `npm run typecheck` → exit 0.

### Step 3: AI spark + chevron (`InlineActivity.tsx`, `ForkBlock.tsx`, `BlockShell.tsx`, `SelectionAsk.tsx`)

**`InlineActivity.tsx`**: Add iconoir import:

```tsx
import { Spark, NavArrowDown, NavArrowRight } from 'iconoir-react'
```

Replace line 21:

```tsx
<span className="ia-spark">
  <Spark width={14} height={14} aria-hidden />
</span>
```

Replace line 23:

```tsx
<span className="ia-chevron">
  {open ? (
    <NavArrowDown width={14} height={14} aria-hidden />
  ) : (
    <NavArrowRight width={14} height={14} aria-hidden />
  )}
</span>
```

**`ForkBlock.tsx`**: Add iconoir import:

```tsx
import { Spark } from 'iconoir-react'
```

Replace line 40:

```tsx
{
  why && (
    <div className="fork-why" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
      <Spark width={12} height={12} aria-hidden /> {why}
    </div>
  )
}
```

**`BlockShell.tsx`**: Add iconoir import:

```tsx
import { Spark } from 'iconoir-react'
```

Replace `✦ Ask AI` in the button (line ~21):

```tsx
<Spark width={12} height={12} aria-hidden style={{ display:'inline-block', verticalAlign:'-1px' }} /> Ask AI
```

**`SelectionAsk.tsx`**: Add iconoir import:

```tsx
import { Spark } from 'iconoir-react'
```

Replace `✦` in the button (line ~52):

```tsx
<Spark width={14} height={14} aria-hidden />
```

**Verify**: `npm run typecheck` → exit 0. `npm test` → all pass. If any test matched the literal `✦` text, update it to use `getByRole`/`getByLabelText` (the `aria-label` strings are unchanged).

### Step 4: Branch chip + status check (`WorkspaceHeader.tsx`, `VaultTree.tsx`)

**`WorkspaceHeader.tsx`**: Add iconoir import:

```tsx
import { GitBranch } from 'iconoir-react'
```

Replace line ~75:

```tsx
{
  meta.branch && (
    <span className="chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
      <GitBranch width={13} height={13} aria-hidden /> {meta.branch}
    </span>
  )
}
```

**`VaultTree.tsx`**: Add `Check` to the existing iconoir import at line 18:

```tsx
import { Folder, Page, NavArrowRight, MoreHoriz, Plus, Check } from 'iconoir-react'
```

Replace lines 255-257:

```tsx
{
  e.status === s.value && <Check width={12} height={12} aria-hidden style={{ opacity: 0.6 }} />
}
```

**Verify**: `npm run typecheck` → exit 0. `npm test` → all pass.

### Step 5: CSS cleanup (`global.css`)

Open `src/renderer/src/theme/global.css`.

**Line 219** — update `.ctl-caret`:

Before:

```css
.ctl-caret {
  font-size: 9px;
  opacity: 0.6;
}
```

After:

```css
.ctl-caret {
  opacity: 0.6;
}
```

**Line 284** — update `.theme-toggle`:

Before:

```css
.theme-toggle {
  all: unset;
  cursor: pointer;
  font-size: 14px;
  color: var(--ink-soft);
  margin-left: auto;
  padding: 2px 0;
  line-height: 1;
}
```

After:

```css
.theme-toggle {
  all: unset;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  color: var(--ink-soft);
  margin-left: auto;
  padding: 2px 0;
}
```

(`font-size` removed — has no effect on SVG. `line-height:1` removed — redundant with flex. `display:inline-flex; align-items:center` added — sizes the button to the icon.)

**Verify**: `npm run typecheck` → exit 0 (no CSS typecheck). `npm test` → all pass.

### Step 6: Final sweep + build

```
rg -n "✦|⎇|▾|▸|○|◑|✓" src/renderer/src/
```

Expected: **no matches** in `.tsx` files. (The `.css` status dots `::before { content:'○' }` are CSS, not JSX — exclude with `--type ts --type tsx` or check manually.)

> Note: `rg` searches literal bytes. The Unicode characters above are multi-byte; confirm your terminal encodes them correctly. Alternatively run:
> `node -e "const fs=require('fs'),g=require('path'); const glyphs=['✦','⎇','▾','▸','○','◑','✓']; /* check tsx files */"` or just do a quick visual scan of the 10 in-scope files.

Then:

```
npm run typecheck
npm test
npm run build
```

All three must exit 0.

### Step 7: Visual confirmation

`npm run dev`, both light and dark themes. Check:

1. Theme-toggle button in the rail header — SunLight icon in light, HalfMoon icon in dark.
2. Composer model/effort dropdowns — `NavArrowDown` caret, same size as before.
3. Settings Models dropdown — `NavArrowDown` caret.
4. InlineActivity (trigger a plan generation) — Spark icon + NavArrowDown/NavArrowRight chevron.
5. ForkBlock with a "why" field — Spark icon inline with text.
6. BlockShell "Ask AI" button — Spark icon + "Ask AI" text.
7. SelectionAsk popup — Spark icon in the trigger button.
8. WorkspaceHeader branch chip — GitBranch icon + branch name.
9. VaultTree status submenu — Check icon on the active status item (opacity 0.6).

No layout shift expected. If any icon is misaligned, adjust `verticalAlign` or `align-items` on the parent only — do not change behavior.

## Test plan

- Existing tests stay green; port any literal-glyph text match to a role/label query.
- No new tests required (pure visual refactor — no logic changes).

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0
- [ ] `npm test` exits 0
- [ ] `npm run build` exits 0
- [ ] `rg -n "✦|⎇|▾|▸" src/renderer/src/**/*.tsx` returns no matches
- [ ] `rg -n "○|◑|✓" src/renderer/src/**/*.tsx` returns no matches (TSX only; CSS status dots are acceptable)
- [ ] All replaced glyphs use iconoir components, sized consistently, `aria-hidden` on decorative ones
- [ ] Visual parity confirmed in light + dark (Step 7 checklist)
- [ ] No files outside the in-scope list are modified (`git diff --name-only`)
- [ ] `docs/plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- After running `npm run typecheck`, an iconoir component import fails with "Module has no exported member" — the icon name is wrong for the installed version. Run `node -e "const ic=require('./node_modules/iconoir-react'); console.log(Object.keys(ic).filter(k=>k.toLowerCase().includes('moon')))"` to find the correct name, use it instead, and record the substitution.
- A test asserts on literal glyph text and the assertion can't be ported to a role/label query without weakening coverage — report the assertion, do not change test intent.
- Replacing a glyph visibly breaks layout (e.g. the `✦ Ask AI` button width/alignment) and the suggested inline-style wrapper doesn't fix it cleanly — report and leave that one glyph for follow-up rather than shipping a broken control.
- The drift check shows an in-scope file changed significantly (e.g. plan 063/065/067 already replaced a caret or migrated the surface) — compare against the excerpt, adapt, and note the divergence in the PR.

## Maintenance notes

- After this lands, the iconography rule is "iconoir only, no text glyphs." Reviewers should reject new JSX containing `✦`/`▾`/`▸`/`⎇`/`✓`.
- The theme-toggle icon reflects the _current_ theme; if a future "system" theme (Direction D1) is added, add a third `Desktop` icon rather than reverting to a glyph.
- The `.ctl-caret` class remains active (the SVG icons carry it for styling); only `font-size` was removed as dead.
- Reviewer: check the Ask-AI buttons, Composer/Settings dropdown carets, and tree status check — those are the most layout-sensitive sites.
