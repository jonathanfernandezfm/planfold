# Plan 068: Replace scattered Unicode glyphs with iconoir icons

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 634b5de..HEAD -- src/renderer/src/App.tsx src/renderer/src/components/InlineActivity.tsx src/renderer/src/components/WorkspaceHeader.tsx src/renderer/src/components/blocks/ForkBlock.tsx src/renderer/src/components/BlockShell.tsx src/renderer/src/components/SelectionAsk.tsx src/renderer/src/components/VaultTree.tsx src/renderer/src/components/Composer.tsx src/renderer/src/components/settings/SettingsView.tsx`
> If any in-scope file changed since this plan was written (Plans 063/065/066/067
> will have edited several), compare the "Current state" excerpts against the
> live code before proceeding.

## Status

- **Priority**: P3
- **Effort**: S-M
- **Risk**: LOW
- **Depends on**: none (coordinate sequencing — easiest if landed *after* 065/066/067 so it sweeps the post-migration JSX once; but it can land first and the migrations then preserve the icons)
- **Category**: refactor / design-cohesion
- **Planned at**: commit `634b5de`, 2026-06-25

## Why this matters

The app uses `iconoir-react` for its icons (Plus, Settings, Folder, Page,
NavArrowRight, HelpCircle, SunLight, ArrowLeft, …) — **except** where a handful
of Unicode glyphs are pasted into JSX as text: `○`/`◑` (theme toggle), `✦`
(the AI "spark" used by Ask-AI, InlineActivity, ForkBlock), `▾`/`▸` (activity
chevron), `⎇` (branch), `✓` (status check). These render inconsistently across
font stacks, can't be sized/colored with the icon utilities, and break the
visual cohesion. This plan replaces every decorative glyph with the matching
iconoir component (sized/colored consistently, `aria-hidden`), so the whole UI
shares one iconography. Pure visual refactor — no behavior changes.

## Current state

> Re-confirm each location against the live file (063-067 may have shifted
> lines). iconoir components used here all exist in `iconoir-react` (the
> project already imports `SunLight` in `SettingsView.tsx:3` and
> `NavArrowRight` in `VaultTree.tsx:18`, confirming the family). If an exact
> name is unavailable, pick the nearest iconoir equivalent and note it.

The glyph sites:

- **Theme toggle** — `src/renderer/src/App.tsx:265-272`:
  ```tsx
  <button className="theme-toggle" …>
    {theme === 'dark' ? '○' : '◑'}
  </button>
  ```
- **InlineActivity** — `src/renderer/src/components/InlineActivity.tsx:21-23`:
  ```tsx
  <span className="ia-spark">✦</span>
  …
  <span className="ia-chevron">{open ? '▾' : '▸'}</span>
  ```
- **WorkspaceHeader branch chip** — `src/renderer/src/components/WorkspaceHeader.tsx:75`:
  ```tsx
  {meta.branch && <span className="chip">⎇ {meta.branch}</span>}
  ```
- **ForkBlock "why"** — `src/renderer/src/components/blocks/ForkBlock.tsx:40`:
  ```tsx
  {why && <div className="fork-why">✦ {why}</div>}
  ```
- **BlockShell trigger** — `src/renderer/src/components/BlockShell.tsx:21`:
  ```tsx
  <button type="button" className="block-ask-btn" aria-label="Ask AI to change this section">
    ✦ Ask AI
  </button>
  ```
- **SelectionAsk trigger** — `src/renderer/src/components/SelectionAsk.tsx:51`:
  ```tsx
  <button type="button" className="sel-ask-btn" aria-label="Ask AI to change selection">
    ✦
  </button>
  ```
- **VaultTree status "selected" check** — `src/renderer/src/components/VaultTree.tsx:255-257` (inside the status `ContextMenuSubPanel`):
  ```tsx
  {e.status === s.value && (
    <span aria-hidden style={{ opacity: 0.6 }}>✓</span>
  )}
  ```
- **Optional "×" remove buttons** — `Composer.tsx:138` (context-dir remove) and `SettingsView.tsx:255` (default-context remove): `<Button …>×</Button>`. These are generic text "×"; replacing with `Xmark` is a nicety. Include only the obvious ones; skip if it complicates layout.

iconoir mapping:
| Glyph | iconoir component | size | notes |
|-------|-------------------|------|-------|
| `○`/`◑` (theme) | `SunLight` (light) / `Moon` (dark) | 16 | render the icon matching the *current* theme |
| `✦` (spark) | `Spark` | 14 (inline) / 12 in tight rows | accent-colored where the glyph was accent |
| `▾`/`▸` (chevron) | `NavArrowDown` (open) / `NavArrowRight` (closed) | 14 | matches existing `.chev` usage |
| `⎇` (branch) | `Branches` | 13 | |
| `✓` (check) | `Check` | 12 | keep the `opacity` via a className |
| `×` (remove) | `Xmark` | 14 | optional |

## Commands you will need

| Purpose   | Command              | Expected on success |
|-----------|----------------------|---------------------|
| Typecheck | `npm run typecheck`  | exit 0              |
| Tests     | `npm test`           | all pass            |
| Build     | `npm run build`      | exit 0              |
| Grep      | `rg -n "✦|⎇|▾|▸|○|◑" src/renderer/src/` | (confirm removal) |

## Scope

**In scope** (the files containing glyphs):
- `src/renderer/src/App.tsx` — theme toggle.
- `src/renderer/src/components/InlineActivity.tsx` — spark + chevron.
- `src/renderer/src/components/WorkspaceHeader.tsx` — branch chip.
- `src/renderer/src/components/blocks/ForkBlock.tsx` — why spark.
- `src/renderer/src/components/BlockShell.tsx` — Ask-AI trigger.
- `src/renderer/src/components/SelectionAsk.tsx` — Ask-AI trigger.
- `src/renderer/src/components/VaultTree.tsx` — status check.
- `src/renderer/src/components/Composer.tsx` — (optional) `×` remove.
- `src/renderer/src/components/settings/SettingsView.tsx` — (optional) `×` remove.

**Out of scope**:
- The CSS `::before` status dot (`.rstat::before`) — that is a CSS shape, not a glyph; leave it.
- The blinking `cursor` (CSS `@keyframes`) — not a glyph.
- `.ctl-caret` CSS rule — leave it (it's unused after 063; retire it only if `rg "ctl-caret" src/` is empty, then delete in this plan as a freebie).
- Any color value. Any behavior. Any className migration (that's 065-067).

## Git workflow

- Branch: `advisor/068-iconography`
- Commit per logical group. Conventional messages:
  - `refactor(ui): replace theme-toggle glyphs with iconoir SunLight/Moon`
  - `refactor(ui): replace AI/branch/chevron glyphs with iconoir icons`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Theme toggle (`App.tsx`)

Add `SunLight, Moon` to the iconoir import (`App.tsx:18`). Replace the glyph line:

```tsx
{theme === 'dark' ? <Moon width={16} height={16} aria-hidden /> : <SunLight width={16} height={16} aria-hidden />}
```

(Icon reflects the *current* theme — light shows the sun, dark shows the moon. If product prefers "icon = the theme you'll switch to", invert; record the choice in the PR.)

**Verify**: `npm run typecheck` → exit 0. `npm test -- src/renderer/src/App.test.tsx` → PASS (the toggle is queried by `aria-label="Toggle theme"`, which is unchanged).

### Step 2: AI spark + chevron (`InlineActivity.tsx`, `ForkBlock.tsx`, `BlockShell.tsx`, `SelectionAsk.tsx`)

In each file, add `Spark` to the iconoir import (and `NavArrowDown`, `NavArrowRight` in `InlineActivity.tsx`) and replace:

- `InlineActivity.tsx`: `<span className="ia-spark">✦</span>` → `<span className="ia-spark"><Spark width={14} height={14} aria-hidden /></span>`; `<span className="ia-chevron">{open ? '▾' : '▸'}</span>` → `<span className="ia-chevron">{open ? <NavArrowDown width={14} height={14} aria-hidden /> : <NavArrowRight width={14} height={14} aria-hidden />}</span>`.
- `ForkBlock.tsx:40`: `<div className="fork-why">✦ {why}</div>` → `<div className="fork-why flex items-center gap-1"><Spark width={12} height={12} aria-hidden /> {why}</div>` (the flex keeps the icon aligned with the text; the `.fork-why` color stays).
- `BlockShell.tsx:21`: `✦ Ask AI` → `<Spark width={12} height={12} aria-hidden style={{ display:'inline-block', verticalAlign:'-1px' }} /> Ask AI` (or wrap in a flex span). Keep `className="block-ask-btn"`.
- `SelectionAsk.tsx:51`: `✦` → `<Spark width={14} height={14} aria-hidden />`.

**Verify**: `npm run typecheck` → exit 0. `npm test -- src/renderer/src/components/InlineActivity.test.tsx src/renderer/src/components/blocks/ForkBlock.test.tsx src/renderer/src/components/BlockShell.test.tsx src/renderer/src/components/AskAiPopover.test.tsx` → PASS. (If a test matched the literal `✦` text, update it to `getByRole`/`getByLabelText`.)

### Step 3: Branch chip (`WorkspaceHeader.tsx`) + status check (`VaultTree.tsx`)

- `WorkspaceHeader.tsx`: add `Branches` to the iconoir import; replace `<span className="chip">⎇ {meta.branch}</span>` with `<span className="chip inline-flex items-center gap-1"><Branches width={13} height={13} aria-hidden /> {meta.branch}</span>`.
- `VaultTree.tsx:255-257`: add `Check` to the iconoir import (`VaultTree.tsx:18`); replace `<span aria-hidden style={{ opacity: 0.6 }}>✓</span>` with `<Check width={12} height={12} aria-hidden className="opacity-60" />`.

**Verify**: `npm run typecheck` → exit 0. `npm test -- src/renderer/src/components/WorkspaceHeader.test.tsx src/renderer/src/components/VaultTree.test.tsx` → PASS.

### Step 4: (Optional) `×` remove buttons

Only if trivial: in `Composer.tsx` and `SettingsView.tsx`, replace `>×<` with `><Xmark width={14} height={14} aria-hidden /><` (add `Xmark` to each iconoir import). Skip if it disturbs the button layout (the icon needs the same vertical alignment as the text "×" did).

**Verify**: `npm run typecheck` → exit 0. `npm test` → all pass.

### Step 5: Final sweep + cleanup

**Verify**:
- `rg -n "✦|⎇|▾|▸" src/renderer/src/` → no matches (the `▾` caret inside `SingleSelect` is now `NavArrowDown`; confirm no stragglers).
- `rg -n "○|◑" src/renderer/src/` → no matches.
- `rg -n "ctl-caret" src/` → if empty, delete the `.ctl-caret` rule from `global.css:219` as a freebie.
- `npm run typecheck` → exit 0. `npm test` → all pass. `npm run build` → exit 0.

### Step 6: Visual confirmation

`npm run dev`, both themes: check the theme-toggle icon, the Ask-AI buttons (selection + per-block + the popover presets stay text), the inline-activity spark + chevron, a fork block with a "why", the workspace header branch chip, and the tree status submenu's check mark on the active status.

**Verify**: every glyph replaced; icons sized/colored consistently; no layout shift.

## Test plan

- Existing tests stay green; port any literal-glyph text match to role/label query.
- No new test (visual refactor).

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0.
- [ ] `npm run build` exits 0.
- [ ] `rg -n "✦|⎇|▾|▸|○|◑" src/renderer/src/` returns no matches.
- [ ] All replaced glyphs use iconoir components, sized consistently, `aria-hidden` on decorative ones.
- [ ] Visual parity (icons render correctly) confirmed in light + dark.
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- A referenced iconoir component (`Spark`, `Branches`, `Check`, `Xmark`, `Moon`, `NavArrowDown`) does not exist by that exact name in this version of `iconoir-react` — pick the nearest named equivalent, record the substitution in the PR, and proceed (do not invent an import).
- A test asserts on literal glyph text and can't be ported to a role/label query without weakening it — report the assertion.
- Replacing a glyph visibly breaks layout (e.g. the `✦ Ask AI` button width/alignment) and a small flex/inline-style wrapper doesn't fix it cleanly — report and leave that one glyph for follow-up rather than shipping a broken control.

## Maintenance notes

- After this lands, the iconography rule is "iconoir only, no text glyphs." Reviewers should reject new JSX containing `✦`/`▾`/etc.
- The theme-toggle icon reflects the *current* theme by default; if a future "system" theme (Direction D1) is added, add a third icon (`Desktop`/`Auto`) rather than reverting to a glyph.
- The `.ctl-caret` CSS rule is likely deletable after this plan + 063; do the `rg` check in Step 5 and remove it if dead.
- Reviewer: check the Ask-AI buttons and the tree status check — those are the most layout-sensitive.
