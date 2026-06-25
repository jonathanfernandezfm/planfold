# Plan 067: Migrate the Settings surface from global CSS to Tailwind

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 634b5de..HEAD -- src/renderer/src/components/settings/SettingsView.tsx src/renderer/src/theme/global.css`
> If either file changed since this plan was written (Plans 062/063 will have
> edited `SettingsView.tsx`), compare the "Current state" excerpts against the
> live code before proceeding.

## Status

- **Priority**: P3
- **Effort**: M
- **Risk**: MED (visual; tests don't assert pixels)
- **Depends on**: `061-single-source-of-truth-design-tokens.md` and `062-segmented-control-primitive.md` (theme/effort already on `<SegmentedControl>`, so `.settings-seg` is gone). Plan 063 migrates the default-model picker to `<SingleSelect>` — not strictly required, but land 063 first to avoid re-editing the Models section.
- **Category**: migration / refactor
- **Planned at**: commit `634b5de`, 2026-06-25

## Why this matters

The full-screen Settings page is styled entirely by ~55 lines of global
classnames in `global.css` (`.settings-*`). Two of its interactive elements —
`.settings-back` and `.settings-nav-item` — are raw `<button>`s declared with
`all:unset` that bypass the `<Button>` component and (per Plan 064) had no
keyboard focus indicator. This plan ports every Settings class to Tailwind
utilities (same bridged tokens), converts `.settings-back` to a `<Button>`, and
deletes the Settings CSS block — leaving Settings styled by the same system as
the rest of the library. It is scoped to ONE component plus its CSS, so it lands
independently of the Composer (065) and nav (066) migrations.

## Current state

> Re-confirm line numbers. By the time you start, Plan 062 has removed
> `.settings-seg` and Plan 063 may have replaced the default-model
> `<DropdownMenu>` with `<SingleSelect>`; neither is touched here.

The component: `src/renderer/src/components/settings/SettingsView.tsx` (304
lines). The CSS: `src/renderer/src/theme/global.css:376-428` (the
`/* ===== Settings (full-screen) ===== */` block), minus `.settings-seg*`
(already removed by 062).

**Load-bearing excerpts (convert exactly these ways):**

`.settings-nav-item` + states (`global.css:391-400`) — raw `<button>` with `all:unset`, an icon + label + optional `.badge`, full-width, `.on` and a `.disabled` class for stubs:

```css
.settings-nav-item {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  text-align: left;
  font-family: var(--ui);
  font-size: 13px;
  color: var(--ink);
  padding: 12px 14px;
  border-radius: 9px;
  transition:
    background 0.12s,
    color 0.12s;
}
.settings-nav-item + .settings-nav-item {
  margin-top: 2px;
}
.settings-nav-item > span {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.settings-nav-item:hover {
  background: var(--hover-bg);
}
.settings-nav-item.on {
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 500;
}
.settings-nav-item svg {
  flex: 0 0 auto;
  color: inherit;
  opacity: 0.85;
}
.settings-nav-item .badge {
  flex: 0 0 auto;
  margin-left: auto;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--ink-soft);
}
```

Keep it a `<button>` (it carries `aria-current`); drop `all:unset` and express via utilities + `cn()`:

```
cn('box-border flex w-full items-center gap-3 rounded-[9px] px-3.5 py-3 text-left font-ui text-[13px] text-ink transition-colors duration-100 outline-none focus-visible:ring-2 focus-visible:ring-accent',
   'hover:bg-[var(--hover-bg)]',
   active && 'bg-accent-soft font-medium text-accent',
   item.stub && 'opacity-60')
```

The `<span>` label child: `className="flex-1 min-w-0 truncate"`. The badge: `className="ml-auto text-[10px] uppercase tracking-[0.06em] text-ink-soft"`. The `+ svg` opacity rule: add `className="shrink-0 opacity-85"` on each icon (or wrap). The `+ .settings-nav-item { margin-top:2px }` adjacent rule becomes `mt-0.5` on every item except the first in its group — simplest is `mt-0.5` on all and a `-mt-0.5`-ish correction is fiddly; prefer adding `mt-0.5` to each item and dropping the first-item special-case (2px gap on the first item is visually negligible) — or keep a tiny residue rule. Choose `mt-0.5` on all items.

`.settings-back` (`global.css:380-383`) — convert the raw `<button>` to `<Button variant="ghost" size="sm">`:

```css
.settings-back {
  all: unset;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-family: var(--ui);
  font-size: 13px;
  color: var(--ink-soft);
  border-radius: 8px;
  padding: 6px 10px;
  transition:
    background 0.12s,
    color 0.12s;
}
.settings-back:hover {
  background: var(--hover-bg);
  color: var(--ink);
}
```

Becomes:

```tsx
<Button
  variant="ghost"
  size="sm"
  onClick={onBack}
  aria-label="Back to workspace"
  className="gap-[7px] rounded-lg px-2.5 py-1.5 text-[13px] text-ink-soft hover:bg-[var(--hover-bg)] hover:text-ink"
>
  <ArrowLeft width={16} height={16} aria-hidden />
  Back
</Button>
```

(`Button` is already imported in `SettingsView.tsx:7`.) Plan 064's `.settings-back:focus-visible` rule becomes dead — remove it in the CSS cleanup.

`.setting-row` two-column (`global.css:405-411`):

```css
.setting-row {
  display: flex;
  align-items: flex-start;
  gap: 28px;
  padding: 24px 0;
  border-bottom: 1px solid var(--line);
}
.setting-row:last-child {
  border-bottom: none;
}
.setting-row-info {
  flex: 1;
  min-width: 0;
}
.setting-row-label {
  font-size: 14.5px;
  font-weight: 500;
  color: var(--ink);
}
.setting-row-desc {
  font-size: 12.5px;
  color: var(--ink-soft);
  margin-top: 6px;
  line-height: 1.55;
}
.setting-row-control {
  flex: 0 0 auto;
}
```

Becomes utility strings on each element; the `:last-child` no-border becomes `last:border-b-0` on `.setting-row`'s utility list.

`ContextSection`'s `<div className="setting-row" style={{ alignItems: 'stretch' }}>` — replace the inline style with `items-stretch` in the className.

**Token mapping** (bridged by 061): `var(--line)`→`border-line`; `var(--ink)`→`text-ink`; `var(--ink-soft)`→`text-ink-soft`; `var(--accent)`→`text-accent`; `var(--accent-soft)`→`bg-accent-soft`; `var(--card)`→`bg-card`; `var(--paper)`→`bg-paper`; `var(--rail-bg)`→`bg-[var(--rail-bg)]`; `var(--hover-bg)`→`bg-[var(--hover-bg)]`; `var(--code-bg)`→`bg-[var(--code-bg)]`; `var(--subtle-bg)`→`bg-[var(--subtle-bg)]`; `var(--read)`→`font-read`; `var(--ui)`→`font-ui`; `var(--mono)`→`font-mono`.

## Commands you will need

| Purpose   | Command                                                                                     | Expected on success |
| --------- | ------------------------------------------------------------------------------------------- | ------------------- |
| Typecheck | `npm run typecheck`                                                                         | exit 0              |
| Tests     | `npm test`                                                                                  | all pass            |
| Settings  | `npm test -- src/renderer/src/components/settings/SettingsView.test.tsx`                    | pass (5)            |
| Build     | `npm run build`                                                                             | exit 0              |
| Grep      | `rg -n "settings-" src/renderer/src/components/settings/ src/renderer/src/theme/global.css` | (removal check)     |

## Scope

**In scope**:

- `src/renderer/src/components/settings/SettingsView.tsx` — port every `settings-*` classname to utilities (via `cn()`); convert `.settings-back` to `<Button>`; replace the one inline `style` with `items-stretch`.
- `src/renderer/src/theme/global.css` — delete the Settings CSS block (lines ~376-428, everything from the Settings comment to end-of-file except any rule confirmed used elsewhere). Remove Plan 064's dead `.settings-back:focus-visible` / `.settings-nav-item:focus-visible` selectors from the focus rule.

**Out of scope**:

- The Models/Context section _behavior_ and the `<SingleSelect>` (063) / `<SegmentedControl>` (062) — already migrated; leave their internals.
- The stub sections' content. Any color value. Any behavior.
- `src/renderer/src/ui/*`.

## Git workflow

- Branch: `advisor/067-settings-tailwind`
- Commit per logical unit. Conventional messages:
  - `refactor(settings): style Settings with Tailwind utilities`
  - `refactor(settings): convert back button to <Button>`
  - `chore(theme): drop Settings global CSS`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Port the shell (root/header/nav/content/panel)

In `SettingsView.tsx`, convert `.settings-root`, `.settings-header`, `.settings-back` (→ `<Button>`), `.settings-title`, `.settings-body`, `.settings-nav`, `.settings-nav-sec`, `.settings-nav-item` (→ utilities + `cn()`, drop `all:unset`), `.settings-content`, `.settings-panel`, `.settings-panel-h`, `.settings-panel-sub` to utility strings using the token mapping. Replace the `section === item.id ? ' on' : ''` and `item.stub ? ' disabled' : ''` string-concatenation on the nav button with a `cn()` call (add `cn` to the `@ui` import). Drop the `.disabled` class (it is not defined in CSS anyway — it currently does nothing; use `opacity-60`/`pointer-events-none` on stubs to actually convey disabled, matching the "Soon" badge intent).

**Verify**: `npm run typecheck` → exit 0. `npm test -- src/renderer/src/components/settings/SettingsView.test.tsx` → PASS (5). Port any class-based query to role/text.

### Step 2: Port the rows + stub + path + dir-row

Convert `.setting-row` (+ `:last-child` → `last:border-b-0`), `.setting-row-info`, `.setting-row-label`, `.setting-row-desc`, `.setting-row-control`, `.settings-path`, `.settings-stub` (+ `h3`, `ul`), `.settings-dir-row`, `.settings-dir-path` to utilities. Replace the `ContextSection` inline `style={{ alignItems: 'stretch' }}` with `items-stretch` in the `setting-row` className.

**Verify**: `npm run typecheck` → exit 0. `npm test -- src/renderer/src/components/settings/SettingsView.test.tsx` → PASS.

### Step 3: Delete the Settings CSS block

**Verify first**: `rg -n "settings-root|settings-header|settings-back|settings-title|settings-body|settings-nav|settings-content|settings-panel|setting-row|settings-path|settings-stub|settings-dir" src/renderer/src/` → the only matches should be inside `global.css` (i.e. the component no longer uses them). If any component file still references one, finish the port before deleting.

Then delete the Settings rules from `global.css` (lines ~376-428). Remove `.settings-back:focus-visible` and `.settings-nav-item:focus-visible` from Plan 064's focus rule (the `<Button>`/utility `focus-visible:ring` now handles it); leave any remaining selectors (e.g. `.rename-input`, `.newfolder-input`) if those classes still exist after Plan 066.

**Verify**: `npm run typecheck` → exit 0. `npm test` → all pass. `npm run build` → exit 0. `rg -n "settings-" src/renderer/src/theme/global.css` → no matches (or only the focus-rule residue if other surfaces still need it).

### Step 4: Visual confirmation (required)

`npm run dev` → open Settings. Verify both themes: header (Back button + "Settings" title), left nav (section headers, items with icons, hover bg, active accent-soft + accent text, stub items dimmed with "Soon" badge, keyboard focus ring), right panel (title + subtitle, setting rows with bottom dividers, vault path card, theme/effort `SegmentedControl`, default-model `SingleSelect`, context dir rows + "Add folder"). Tab through the nav to confirm the focus ring still appears (now from the utility `focus-visible:ring`).

**Verify**: no visible regression in light + dark; keyboard focus still visible.

## Test plan

- Existing `SettingsView.test.tsx` (5) stays green; port class-based queries to role/text.
- No new test (styling migration).

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0.
- [ ] `npm run build` exits 0.
- [ ] No `settings-*` classname remains in `SettingsView.tsx` (except references inside string literals of the stub copy, if any — none expected).
- [ ] Settings CSS block deleted from `global.css`; Plan 064's dead `.settings-back`/`.settings-nav-item` focus selectors removed.
- [ ] `.settings-back` is a `<Button>`; `.settings-nav-item` has a `focus-visible:ring`.
- [ ] Visual parity confirmed in light + dark (Step 4).
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- Plan 061 or 062 is not merged — do 061 (and preferably 062) first; the bridged tokens and the removed `.settings-seg` are assumed.
- A `settings-*` class is referenced from outside `SettingsView.tsx` (unlikely) — do not delete its CSS; report.
- A utility cannot reproduce a value (e.g. `letter-spacing:.09em` on `.settings-nav-sec` → `tracking-[0.09em]` works; if something doesn't, report and fall back to inline `style` for that one property).
- A visual regression you cannot resolve appears — report; do not ship a broken Settings.
- A test depends on a removed class in a way that can't be ported to a behavior assertion — report the assertion.

## Maintenance notes

- After this lands, Settings is styled like the library; future sections (Developer/Integrations/Account/Experimentals when built out, and the concurrent batch's Providers section) use utilities, not new `global.css` rules.
- The `.disabled` class on stub nav items did nothing before; this plan actually makes stubs look disabled (`opacity-60`). If product wants them fully clickable-as-teaser instead, drop the dimming — but record the choice.
- Reviewer: focus on the active nav-item accent, the stub dimming, and the back button's focus ring.
