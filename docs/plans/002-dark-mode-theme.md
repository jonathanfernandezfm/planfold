# Plan 002: Add Dark Mode Theme Support

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat cac03a3..HEAD -- src/renderer/src/theme/global.css src/renderer/src/theme/tailwind.css src/renderer/src/App.tsx src/renderer/index.html src/renderer/src/ui/Button.tsx src/renderer/src/ui/Checkbox.tsx src/renderer/src/ui/ContextMenu.tsx src/renderer/src/ui/DropdownMenu.tsx src/renderer/src/ui/Popover.tsx src/renderer/src/ui/Dialog.tsx`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: LOW
- **Depends on**: none
- **Category**: dx
- **Planned at**: commit `cac03a3`, 2026-06-25

## Why this matters

The app currently has a single light theme hardcoded throughout `global.css` and UI component files. All color values are warm off-white / warm near-black tones that look poor in dark system environments. Adding dark mode requires: (a) replacing ~28 hardcoded hex values in `global.css` with CSS variables; (b) replacing ~15 hardcoded colors in the UI component files with CSS variable references; (c) defining the dark palette via `html[data-theme="dark"]` CSS selector; (d) a tiny React hook that reads/writes `localStorage` and picks up `prefers-color-scheme` automatically; and (e) a toggle button in the rail header. No Electron IPC changes are needed — all theming happens in the renderer.

## Current state

### File roles

| File                                   | Role                                                                                                                                                                                                                                                                                    |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/renderer/src/theme/global.css`    | All design tokens (`:root`) and every CSS class used in the app. Currently 174 lines. Source of truth for visual style.                                                                                                                                                                 |
| `src/renderer/src/theme/tailwind.css`  | Tailwind v4 `@theme` block that mirrors the same tokens as `--color-*` CSS custom properties. Tailwind utilities like `bg-paper` resolve to `var(--color-paper)` at runtime — overriding `--color-paper` in a dark selector updates them automatically. No changes needed to this file. |
| `src/renderer/index.html`              | Entry HTML. Currently 9 lines, no theme script.                                                                                                                                                                                                                                         |
| `src/renderer/src/App.tsx`             | Root React component. Brand section (lines 192–195) is where the toggle lives.                                                                                                                                                                                                          |
| `src/renderer/src/ui/Button.tsx`       | Contains hardcoded `#F1EEE8`, `#eccaca`, `#a23b3b`, `#fdf5f5` in Tailwind classes.                                                                                                                                                                                                      |
| `src/renderer/src/ui/Checkbox.tsx`     | Contains hardcoded `#FBEAC9` (doing-state stripes).                                                                                                                                                                                                                                     |
| `src/renderer/src/ui/ContextMenu.tsx`  | Contains hardcoded `#F1EEE8` (highlight), `#a23b3b` (danger), shadow rgba.                                                                                                                                                                                                              |
| `src/renderer/src/ui/DropdownMenu.tsx` | Contains hardcoded `#F1EEE8` (highlight), shadow rgba.                                                                                                                                                                                                                                  |
| `src/renderer/src/ui/Popover.tsx`      | Contains hardcoded shadow rgba.                                                                                                                                                                                                                                                         |
| `src/renderer/src/ui/Dialog.tsx`       | Contains hardcoded shadow rgba.                                                                                                                                                                                                                                                         |

### Key excerpts (verify these match the live code before proceeding)

**global.css `:root` block (lines 3–8):**

```css
:root {
  --paper: #fcfbf9;
  --ink: #1e1b17;
  --ink-soft: #6b655c;
  --line: #eae6de;
  --card: #ffffff;
  --accent: #5b53e0;
  --accent-soft: #eeedfb;
  --doing: #e9a23b;
  --done: #4ca06a;
  --todo: #9a948a;
  --ui: 'Inter', system-ui, sans-serif;
  --read: 'Newsreader', Georgia, serif;
  --mono: 'JetBrains Mono', monospace;
}
```

**Button.tsx cva definition (lines 9–15):**

```tsx
variants: {
  variant: {
    primary: 'bg-accent text-white hover:opacity-90',
    ghost: 'border border-line bg-paper text-ink-soft hover:bg-[#F1EEE8] hover:text-ink',
    danger: 'border border-[#eccaca] bg-white text-[#a23b3b] hover:bg-[#fdf5f5]'
  },
```

**App.tsx brand section (lines 192–195):**

```tsx
<aside className="rail" style={{ width: railWidth }}>
  <div className="brand">
    <span className="dot" /> Planfold
  </div>
```

### Design strategy

Use `html[data-theme="dark"]` attribute selector on the `<html>` element. CSS variables in this block override both the `:root` block in `global.css` AND the `@theme` block (which Tailwind v4 emits as `:root` variables). The `html` selector combined with `[data-theme="dark"]` attribute has specificity `0-1-1`, which beats `:root`'s `0-1-0` — so dark overrides win cleanly.

The warm dark palette mirrors the app's warm tone: `--paper: #1A1714` (warm near-black), `--ink: #EAE5DC` (warm off-white). Status colors (`--doing`, `--done`) are unchanged — they're vivid enough for both modes.

## Commands you will need

| Purpose   | Command          | Expected on success       |
| --------- | ---------------- | ------------------------- |
| Typecheck | `pnpm typecheck` | exit 0, no errors         |
| Tests     | `pnpm test`      | all pass                  |
| Dev       | `pnpm dev`       | app opens, no console err |

## Scope

**In scope** (the only files you should modify or create):

- `src/renderer/src/theme/global.css`
- `src/renderer/src/theme/useTheme.ts` (create new)
- `src/renderer/src/App.tsx`
- `src/renderer/index.html`
- `src/renderer/src/ui/Button.tsx`
- `src/renderer/src/ui/Checkbox.tsx`
- `src/renderer/src/ui/ContextMenu.tsx`
- `src/renderer/src/ui/DropdownMenu.tsx`
- `src/renderer/src/ui/Popover.tsx`
- `src/renderer/src/ui/Dialog.tsx`

**Out of scope** (do NOT touch, even though they look related):

- `src/renderer/src/theme/tailwind.css` — Tailwind v4 utilities already use `var(--color-*)`, which the dark block overrides automatically. No changes needed.
- `src/main/index.ts` and all main-process files — Electron `nativeTheme` IPC is a follow-up, not part of this plan.
- `src/preload/index.ts` — no changes needed.
- Any component files NOT listed above — their Tailwind classes already use design tokens (`bg-paper`, `text-ink`, etc.) that adapt automatically.

## Git workflow

- Branch: `feat/dark-mode-theme`
- Commit after each step using conventional commits, e.g.:
  - `feat(theme): tokenize hardcoded colors in global.css`
  - `feat(theme): add dark mode palette block`
  - `feat(theme): fix hardcoded colors in ui components`
  - `feat(theme): add useTheme hook and toggle button`
- Do NOT push or open a PR unless instructed.

---

## Steps

### Step 1: Add new CSS variable tokens to `:root` in global.css

Open `src/renderer/src/theme/global.css`. The current `:root` block ends at line 8 with the font variables. Append the following new tokens to the `:root` block, after the existing `--todo` and font lines but BEFORE the closing `}`:

```css
/* Secondary surface tokens */
--rail-bg: #faf8f4;
--subtle-bg: #fbfaf7;
--hover-bg: #f1eee8;
--code-bg: #f4f2ed;
--typing-bg: #f6f4ef;
/* AI/thinking display */
--thinking-bg: #fbfaff;
--thinking-border: #e7e4f4;
--thinking-text: #4a4660;
--ia-text: #46413a;
/* Prose and status text */
--prose-body: #2a2620;
--rstat-doing-text: #9a6a12;
--rstat-done-text: #3f7a57;
/* Accent variants */
--focus-border: #cfc9f4;
--accent-ring: #ddd9f6;
--accent-text: #37327a;
--accent-deep: #2c2895;
/* State-specific */
--doing-soft: #fbeac9;
/* Danger */
--danger-border: #eccaca;
--danger-bg: #fdf5f5;
--danger-text: #a23b3b;
/* Transparent paper (for gradient fade) */
--paper-transparent: rgba(252, 251, 249, 0);
/* Shadows */
--shadow-composer: 0 6px 22px rgba(30, 27, 23, 0.06);
--shadow-composer-focus: 0 10px 30px rgba(91, 83, 224, 0.12);
--shadow-popover: 0 14px 36px rgba(30, 27, 23, 0.16);
--shadow-dialog: 0 24px 60px rgba(30, 27, 23, 0.22);
```

The `:root` block after your edit should look like:

```css
:root {
  --paper: #fcfbf9;
  --ink: #1e1b17;
  --ink-soft: #6b655c;
  --line: #eae6de;
  --card: #ffffff;
  --accent: #5b53e0;
  --accent-soft: #eeedfb;
  --doing: #e9a23b;
  --done: #4ca06a;
  --todo: #9a948a;
  --ui: 'Inter', system-ui, sans-serif;
  --read: 'Newsreader', Georgia, serif;
  --mono: 'JetBrains Mono', monospace;
  /* Secondary surface tokens */
  --rail-bg: #faf8f4;
  --subtle-bg: #fbfaf7;
  --hover-bg: #f1eee8;
  --code-bg: #f4f2ed;
  --typing-bg: #f6f4ef;
  /* AI/thinking display */
  --thinking-bg: #fbfaff;
  --thinking-border: #e7e4f4;
  --thinking-text: #4a4660;
  --ia-text: #46413a;
  /* Prose and status text */
  --prose-body: #2a2620;
  --rstat-doing-text: #9a6a12;
  --rstat-done-text: #3f7a57;
  /* Accent variants */
  --focus-border: #cfc9f4;
  --accent-ring: #ddd9f6;
  --accent-text: #37327a;
  --accent-deep: #2c2895;
  /* State-specific */
  --doing-soft: #fbeac9;
  /* Danger */
  --danger-border: #eccaca;
  --danger-bg: #fdf5f5;
  --danger-text: #a23b3b;
  /* Transparent paper (for gradient fade) */
  --paper-transparent: rgba(252, 251, 249, 0);
  /* Shadows */
  --shadow-composer: 0 6px 22px rgba(30, 27, 23, 0.06);
  --shadow-composer-focus: 0 10px 30px rgba(91, 83, 224, 0.12);
  --shadow-popover: 0 14px 36px rgba(30, 27, 23, 0.16);
  --shadow-dialog: 0 24px 60px rgba(30, 27, 23, 0.22);
}
```

**Verify**: `pnpm typecheck` → exit 0. (CSS changes don't affect TypeScript, but run it to confirm the build chain is healthy.)

---

### Step 2: Replace hardcoded hex values in global.css with the new var() references

Apply all of the following replacements to `src/renderer/src/theme/global.css`. Each entry shows the current literal value and the replacement. Apply them in order. Use exact matches — the surrounding CSS context is shown for safety.

#### 2a. Empty button background

Find: `.empty button { font-family:var(--ui); font-size:14px; padding:10px 16px; border:1px solid var(--line); border-radius:10px; background:#fff; cursor:pointer; }`
Replace `background:#fff` with `background:var(--card)`

#### 2b. Rail background

Find: `.rail { width:256px; border-right:1px solid var(--line); padding:14px 10px; background:#FAF8F4;`
Replace `background:#FAF8F4` with `background:var(--rail-bg)`

#### 2c. rstat todo text color

Find: `.rstat.todo { color:#8f8a80; }`
Replace with: `.rstat.todo { color:var(--ink-soft); }`

#### 2d. rstat doing text color

Find: `.rstat.doing { color:#9a6a12; }`
Replace with: `.rstat.doing { color:var(--rstat-doing-text); }`

#### 2e. rstat done text color

Find: `.rstat.done { color:#3f7a57; }`
Replace with: `.rstat.done { color:var(--rstat-done-text); }`

#### 2f. Prose body text color

Find (in `.prose p, .prose li`): `color:#2A2620`
Replace with: `color:var(--prose-body)`

#### 2g. Prose code block background

Find (in `.prose code`): `background:#F4F2ED`
Replace with: `background:var(--code-bg)`

#### 2h. Fork header background

Find (in `.fork-h`): `background:#FBFAF7`
Replace with: `background:var(--subtle-bg)`
_(There are two occurrences of `background:#FBFAF7` in global.css — one in `.fork-h` and one in `.fork-why`. Replace both.)_

#### 2i. Option hover background

Find (in `.opt:hover`): `background:#FAF9F6`
Replace with: `background:var(--subtle-bg)`

#### 2j. Task status box doing — gradient

Find: `background:repeating-linear-gradient(45deg,#fff,#fff 3px,#FBEAC9 3px,#FBEAC9 6px)`
Replace with: `background:repeating-linear-gradient(45deg,var(--card),var(--card) 3px,var(--doing-soft) 3px,var(--doing-soft) 6px)`

#### 2k. Diagram node box white background

Find (in `.nbox`): `background:#fff`
Replace with: `background:var(--card)`

#### 2l. Diagram active node text color

Find (in `.nbox.acc`): `color:#2c2895`
Replace with: `color:var(--accent-deep)`

#### 2m. Typing tail background

Find (in `.typing-tail`): `background:#F6F4EF`
Replace with: `background:var(--typing-bg)`

#### 2n. Modelchip text color

Find (in `.modelchip`): `color:#37327a`
Replace with: `color:var(--accent-text)`

#### 2o. Modelchip border

Find (in `.modelchip`): `border:1px solid #ddd9f6`
Replace with: `border:1px solid var(--accent-ring)`

#### 2p. Stop button danger styles

Find: `.btn.stop { font-family:var(--ui); font-size:12px; font-weight:500; padding:5px 11px; border-radius:8px; border:1px solid #eccaca; background:#fff; color:#a23b3b; cursor:pointer; }`
Replace the three hardcoded values:

- `border:1px solid #eccaca` → `border:1px solid var(--danger-border)`
- `background:#fff` → `background:var(--card)`
- `color:#a23b3b` → `color:var(--danger-text)`

#### 2q. Inline activity summary text

Find (in `.ia-summary`): `color:#46413a`
Replace with: `color:var(--ia-text)`

#### 2r. Thinking box — text, background, and border

The `.ia-thinking` rule currently contains:

```css
.ia-thinking {
  font-family: var(--read);
  font-style: italic;
  font-size: 13.5px;
  color: #4a4660;
  white-space: pre-wrap;
  max-height: 180px;
  overflow: auto;
  margin: 0;
  background: #fbfaff;
  border: 1px solid #e7e4f4;
  border-radius: 8px;
  padding: 10px;
}
```

Replace:

- `color:#4a4660` → `color:var(--thinking-text)`
- `background:#FBFAFF` → `background:var(--thinking-bg)`
- `border:1px solid #E7E4F4` → `border:1px solid var(--thinking-border)`

#### 2s. Inline activity actions list text

Find (in `.ia-actions li`): `color:#46413a`
Replace with: `color:var(--ia-text)`

#### 2t. Rename input background

Find (in `.rename-input`): `background:#fff`
Replace with: `background:var(--card)`

#### 2u. Composer bar gradient fade

Find (in `.composer-bar`): `background:linear-gradient(180deg, rgba(252,251,249,0), var(--paper) 34%)`
Replace with: `background:linear-gradient(180deg, var(--paper-transparent), var(--paper) 34%)`

#### 2v. Composer field box shadow

Find (in `.composer-field`): `box-shadow:0 6px 22px rgba(30,27,23,.06)`
Replace with: `box-shadow:var(--shadow-composer)`

#### 2w. Composer field focus box shadow

Find (in `.composer-field:focus-within`): `box-shadow:0 10px 30px rgba(91,83,224,.12)`
Replace with: `box-shadow:var(--shadow-composer-focus)`

#### 2x. Composer field focus border color

Find (in `.composer-field:focus-within`): `border-color:#cfc9f4`
Replace with: `border-color:var(--focus-border)`

#### 2y. CTL (tag pill) background

Find (in `.ctl`): `background:#FAF8F4`
Replace with: `background:var(--rail-bg)`

#### 2z. CTL hover background

Find (in `.ctl:hover`): `background:#F1EEE8`
Replace with: `background:var(--hover-bg)`

#### 2aa. Tree row hover background

Find (in `.trow:hover`): `background:#F1EEE8`
Replace with: `background:var(--hover-bg)`

After all replacements, run a search to verify no hex literals remain in the core style rules:

**Verify**: `grep -n '#[0-9A-Fa-f]\{3,6\}' src/renderer/src/theme/global.css`

The only remaining hex values should be the ones still in the `:root` block (the source-of-truth token definitions). Any hex literal outside `:root` is a missed replacement — fix it before continuing.

**Verify**: `pnpm typecheck` → exit 0

---

### Step 3: Add the dark theme palette block to global.css

Append the following block at the END of `src/renderer/src/theme/global.css`, after all existing rules:

```css
/* ===== Dark theme ===== */
html[data-theme='dark'] {
  /* Core palette */
  --paper: #1a1714;
  --ink: #eae5dc;
  --ink-soft: #9b9389;
  --line: #302c27;
  --card: #211e1a;
  --accent: #7b74ee;
  --accent-soft: #201c38;
  --todo: #6d6760;

  /* Secondary surface */
  --rail-bg: #161310;
  --subtle-bg: #1d1a16;
  --hover-bg: #2b2722;
  --code-bg: #252118;
  --typing-bg: #22201b;

  /* AI/thinking display */
  --thinking-bg: #1c1825;
  --thinking-border: #2e2960;
  --thinking-text: #beb7e0;
  --ia-text: #b8b0a8;

  /* Prose and status text */
  --prose-body: #cfc9c0;
  --rstat-doing-text: #c9923a;
  --rstat-done-text: #5dad76;

  /* Accent variants */
  --focus-border: #9e98e8;
  --accent-ring: #3b3675;
  --accent-text: #b0a8e8;
  --accent-deep: #a8a4f0;

  /* State-specific */
  --doing-soft: #3a2d10;

  /* Danger */
  --danger-border: #5a2828;
  --danger-bg: #2a1818;
  --danger-text: #e88080;

  /* Transparent paper */
  --paper-transparent: rgba(26, 23, 20, 0);

  /* Shadows */
  --shadow-composer: 0 6px 22px rgba(0, 0, 0, 0.18);
  --shadow-composer-focus: 0 10px 30px rgba(91, 83, 224, 0.25);
  --shadow-popover: 0 14px 36px rgba(0, 0, 0, 0.4);
  --shadow-dialog: 0 24px 60px rgba(0, 0, 0, 0.55);

  /* Tailwind token mirrors (--color-* used by Tailwind v4 utilities) */
  --color-paper: #1a1714;
  --color-ink: #eae5dc;
  --color-ink-soft: #9b9389;
  --color-line: #302c27;
  --color-card: #211e1a;
  --color-accent: #7b74ee;
  --color-accent-soft: #201c38;
  --color-background: #1a1714;
  --color-foreground: #eae5dc;
  --color-border: #302c27;
  --color-primary: #7b74ee;
  --color-muted-foreground: #9b9389;
}
```

**Rationale for Tailwind mirrors**: Tailwind v4 emits `@theme` variables as `:root { --color-paper: #fcfbf9; }`. The `html[data-theme="dark"]` selector (specificity `0-1-1`) beats `:root` (`0-1-0`), so overriding `--color-paper` here causes all `bg-paper`, `text-paper`, etc. Tailwind utilities to automatically use the dark value. No changes to `tailwind.css` are required.

**Verify**: `pnpm typecheck` → exit 0

---

### Step 4: Fix hardcoded colors in UI component files

Apply each of the following edits. Every file is in `src/renderer/src/ui/`.

#### 4a. Button.tsx

Current lines 11–13:

```tsx
    ghost: 'border border-line bg-paper text-ink-soft hover:bg-[#F1EEE8] hover:text-ink',
    danger: 'border border-[#eccaca] bg-white text-[#a23b3b] hover:bg-[#fdf5f5]'
```

Replace with:

```tsx
    ghost: 'border border-line bg-paper text-ink-soft hover:bg-[var(--hover-bg)] hover:text-ink',
    danger: 'border border-[var(--danger-border)] bg-card text-[var(--danger-text)] hover:bg-[var(--danger-bg)]'
```

Note: `bg-white` becomes `bg-card` — the card token adapts to dark mode; white does not.

#### 4b. Checkbox.tsx

Current line 13 (inside the `className` string):

```
data-[state=indeterminate]:bg-[#FBEAC9]
```

Replace with:

```
data-[state=indeterminate]:bg-[var(--doing-soft)]
```

#### 4c. ContextMenu.tsx

Three changes:

**Change 1** — SubTrigger highlight (line ~16):
Current:

```
data-[highlighted]:bg-[#F1EEE8] data-[state=open]:bg-[#F1EEE8]
```

Replace with:

```
data-[highlighted]:bg-[var(--hover-bg)] data-[state=open]:bg-[var(--hover-bg)]
```

**Change 2** — ContextMenuContent shadow (line ~35):
Current: `shadow-[0_14px_36px_rgba(30,27,23,0.18)]`
Replace with: `shadow-[var(--shadow-popover)]`

**Change 3** — ContextMenuItem danger color (line ~57):
Current: `danger && 'text-[#a23b3b]'`
Replace with: `danger && 'text-[var(--danger-text)]'`

**Change 4** — ContextMenuSubPanel shadow (line ~80):
Current: `shadow-[0_14px_36px_rgba(30,27,23,0.18)]`
Replace with: `shadow-[var(--shadow-popover)]`

**Change 5** — ContextMenuItem highlight (line ~56):
Current: `data-[highlighted]:bg-[#F1EEE8]`
Replace with: `data-[highlighted]:bg-[var(--hover-bg)]`

#### 4d. DropdownMenu.tsx

**Change 1** — DropdownMenuContent shadow (line ~20):
Current: `shadow-[0_14px_36px_rgba(30,27,23,0.16)]`
Replace with: `shadow-[var(--shadow-popover)]`

**Change 2** — DropdownMenuItem highlight (line ~41):
Current: `data-[highlighted]:bg-[#F1EEE8]`
Replace with: `data-[highlighted]:bg-[var(--hover-bg)]`

#### 4e. Popover.tsx

Current (line ~23): `shadow-[0_14px_36px_rgba(30,27,23,0.16)]`
Replace with: `shadow-[var(--shadow-popover)]`

#### 4f. Dialog.tsx

Current (line ~19): `shadow-[0_24px_60px_rgba(30,27,23,0.22)]`
Replace with: `shadow-[var(--shadow-dialog)]`

Leave `bg-black/30` on the overlay unchanged — it is an intentional semi-transparent scrim that works correctly in both modes.

**Verify**: `pnpm typecheck` → exit 0, no errors

---

### Step 5: Add FOUC prevention to index.html

Open `src/renderer/index.html`. The current file is:

```html
<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <title>Planfold</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

Add an inline script to `<head>` that applies `data-theme` synchronously before any CSS renders (prevents a white flash on load for dark-mode users):

```html
<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <title>Planfold</title>
    <script>
      ;(function () {
        var s = localStorage.getItem('planfold.theme')
        if (
          s === 'dark' ||
          (s == null && window.matchMedia('(prefers-color-scheme: dark)').matches)
        ) {
          document.documentElement.dataset.theme = 'dark'
        }
      })()
    </script>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

The script is intentionally minified (no line breaks) so the `<head>` stays compact. It runs synchronously and has no external dependencies.

**Verify**: Open `src/renderer/index.html` and confirm the inline script is present. No build step needed for this file.

---

### Step 6: Create the useTheme hook

Create a new file `src/renderer/src/theme/useTheme.ts` with the following content:

```typescript
import { useEffect, useState } from 'react'

type Theme = 'light' | 'dark'
const STORAGE_KEY = 'planfold.theme'

function getInitialTheme(): Theme {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (stored === 'light' || stored === 'dark') return stored
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function useTheme(): { theme: Theme; setTheme: (t: Theme) => void } {
  const [theme, setThemeState] = useState<Theme>(getInitialTheme)

  useEffect(() => {
    document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : ''
    localStorage.setItem(STORAGE_KEY, theme)
  }, [theme])

  function setTheme(t: Theme): void {
    setThemeState(t)
  }

  return { theme, setTheme }
}
```

**Behavior**:

- On first load with no stored preference: reads `prefers-color-scheme`
- After user toggles: writes to `localStorage('planfold.theme')` and applies `data-theme` attribute to `<html>`
- System preference changes do NOT override a stored preference (once the user has toggled, their choice sticks)

**Verify**: `pnpm typecheck` → exit 0

---

### Step 7: Wire theme toggle into App.tsx

#### 7a. Import useTheme

Open `src/renderer/src/App.tsx`. Add the import near the top, after existing imports:

```tsx
import { useTheme } from './theme/useTheme'
```

#### 7b. Call the hook inside the App component

Inside the `App` function body (after the existing `useState` / `useRef` calls), add:

```tsx
const { theme, setTheme } = useTheme()
```

#### 7c. Add the toggle button to the brand section

The current brand section (lines ~192–195):

```tsx
<aside className="rail" style={{ width: railWidth }}>
  <div className="brand">
    <span className="dot" /> Planfold
  </div>
```

Replace with:

```tsx
<aside className="rail" style={{ width: railWidth }}>
  <div className="brand">
    <span className="dot" /> Planfold
    <button
      className="theme-toggle"
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      aria-label="Toggle theme"
      type="button"
    >
      {theme === 'dark' ? '○' : '◑'}
    </button>
  </div>
```

The `○` / `◑` glyphs read as "full circle / half-dark circle", hinting at light/dark state. No emoji, no SVG dependency.

#### 7d. Add .theme-toggle CSS rule to global.css

Add the following rule near the end of `global.css`, just before the `/* ===== Dark theme =====` block:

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
.theme-toggle:hover {
  color: var(--ink);
}
```

**Verify**: `pnpm typecheck` → exit 0

---

## Test plan

There are no existing automated tests for visual theme behavior (the test suite covers vault operations and streaming). No new unit tests are needed for this plan — the `useTheme` hook is thin wrapper logic over `localStorage` and the DOM.

**Manual verification** (required before marking DONE):

1. Run `pnpm dev` to start the app.
2. Confirm the app opens in light mode (warm off-white background).
3. Click the `◑` toggle in the rail header. The app should immediately switch to dark mode (warm dark background).
4. The toggle icon should change to `○`.
5. Close and reopen the app (`pnpm dev`). The app should reopen in dark mode.
6. Click the toggle again. App switches back to light. Close and reopen — stays light.
7. Open DevTools → Application → Local Storage. Confirm `planfold.theme` key exists with value `"light"` or `"dark"`.
8. Delete the `planfold.theme` key from DevTools. Reload. App should follow `prefers-color-scheme`.
9. Verify no visual regressions:
   - Rail sidebar, plan list, and brand header render correctly in both modes.
   - Composer text input has correct border and shadow in both modes.
   - Context menus and popovers appear with correct background and shadows.
   - Prose text in the plan document is legible in both modes.
   - Task checkboxes (todo/doing/done) show correct colors in both modes.
   - The `◑`/`○` toggle is visible and clickable in both modes.

**Verify**: `pnpm typecheck` → exit 0 && `pnpm test` → all pass

---

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `pnpm typecheck` exits 0
- [ ] `pnpm test` exits 0
- [ ] `grep -n '#[0-9A-Fa-f]\{3,6\}' src/renderer/src/theme/global.css` — all matches are inside the `:root` block (lines 1–35 approx) or the `html[data-theme="dark"]` block. No hardcoded hex outside those two blocks.
- [ ] `grep -rn '#[0-9A-Fa-f]\{3,8\}' src/renderer/src/ui/` — no matches (all component hardcodes replaced with CSS variable references)
- [ ] `grep -n 'data-theme' src/renderer/index.html` — returns a match (inline script exists)
- [ ] `grep -n 'useTheme' src/renderer/src/App.tsx` — returns matches (hook imported and called)
- [ ] `grep -rn 'html\[data-theme' src/renderer/src/theme/global.css` — returns a match (dark block exists)
- [ ] No files outside the in-scope list are modified (`git status`)
- [ ] `docs/plans/README.md` status row updated to DONE

---

## STOP conditions

Stop and report back (do not improvise) if:

- The `:root` block in `global.css` doesn't match the excerpt in "Current state" (the file has been updated since this plan was written).
- Any file in the scope list doesn't match its excerpt — check the drift before touching it.
- Step 2's verify grep finds hex literals outside `:root` that don't match any entry in the replacement list — means a new hardcode was added since this plan was written.
- `shadow-[var(--shadow-popover)]` in a Tailwind class fails to apply a visible shadow — Tailwind v4 may require a different syntax for CSS-variable-based arbitrary shadows. If so, stop and report the Tailwind version output for `pnpm tailwindcss --version`.
- `pnpm typecheck` fails after any step with an error that is NOT in the files you just edited — indicates a pre-existing issue; do not fix it as part of this plan.

---

## Maintenance notes

- **Dual naming is intentional**: `global.css` uses short names (`--paper`) for CSS class rules; Tailwind uses `--color-paper` for its utilities. The `html[data-theme="dark"]` block in Step 3 overrides both sets. If future token additions follow only one naming convention, consider consolidating — but that's a separate cleanup plan.
- **Adding new colors**: Any new color added to the app must be: (a) a CSS variable in `:root`, (b) used via `var(--name)` everywhere, and (c) overridden in the `html[data-theme="dark"]` block. A hardcoded hex literal is a dark-mode regression.
- **Electron nativeTheme**: This plan does not sync with Electron's native OS theme API (`nativeTheme` in main process). A follow-up can add an IPC handler so `nativeTheme.shouldUseDarkColors` changes trigger a renderer theme switch — useful if the user has the app set to "auto" and switches their OS appearance while the app is open.
- **CSS variable shadows in Tailwind v4**: The pattern `shadow-[var(--shadow-popover)]` is not a standard Tailwind utility but an arbitrary value. It generates `.shadow-\[var\(--shadow-popover\)\] { box-shadow: var(--shadow-popover); }` which is valid CSS. If the app upgrades to a future Tailwind version that breaks arbitrary CSS variable syntax, the shadows may need to be moved to global.css rules instead of component className strings.
