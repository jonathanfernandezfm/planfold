# Plan 053: Separate the settings nav groups with dividers and slim the nav item buttons

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md` — unless a reviewer dispatched you and told you
> they maintain the index.
>
> **Drift check (run first)**:
> `git diff --stat 634b5de..HEAD -- src/renderer/src/components/settings/SettingsView.tsx src/renderer/src/theme/global.css`
> If either in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: dx (UI polish)
- **Planned at**: commit `634b5de`, 2026-06-25

## Why this matters

The Settings screen's left navigation menu lists eight sections grouped under
three headers — **General**, **Preferences**, **Advanced**. Today those groups
are separated only by a small uppercase label and (intended) whitespace, but a
CSS bug collapses that whitespace so the groups read as one undifferentiated
list (see "Current state" for the exact mechanism). The user wants clear visual
separation between groups, and the nav item buttons trimmed down a little so the
menu feels tighter. This is purely a styling/structure change in the settings
nav — no behavior, routing, or content changes.

## Current state

Two files are involved.

### File 1 — `src/renderer/src/components/settings/SettingsView.tsx`

This renders the nav. Each group is wrapped in a **class-less** `<div>`, and
inside it a `settings-nav-sec` header followed by the group's item buttons
(`src/renderer/src/components/settings/SettingsView.tsx:77-96`):

```tsx
<nav className="settings-nav" aria-label="Settings sections">
  {NAV.map((grp) => (
    <div key={grp.group}>
      <div className="settings-nav-sec">{grp.group}</div>
      {grp.items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={
            'settings-nav-item' +
            (section === item.id ? ' on' : '') +
            (item.stub ? ' disabled' : '')
          }
          aria-current={section === item.id ? 'true' : undefined}
          onClick={() => setSection(item.id)}
        >
          {item.icon}
          <span>{item.label}</span>
          {item.stub && <span className="badge">Soon</span>}
        </button>
      ))}
    </div>
  ))}
</nav>
```

The three groups come from the `NAV` constant
(`src/renderer/src/components/settings/SettingsView.tsx:26-48`): `General`,
`Preferences`, `Advanced`.

### File 2 — `src/renderer/src/theme/global.css`

The nav styles live at `src/renderer/src/theme/global.css:386-400`:

```css
.settings-nav {
  flex: 0 0 300px;
  border-right: 1px solid var(--line);
  background: var(--rail-bg);
  padding: 28px 16px;
  overflow-y: auto;
}
.settings-nav-sec {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.09em;
  color: var(--ink-soft);
  margin: 36px 14px 10px;
}
.settings-nav-sec:first-child {
  margin-top: 6px;
}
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

**The latent bug that causes the cramping** (understand this before editing — it
explains the change in Step 2): `.settings-nav-sec` is given `margin-top:36px`
to space groups apart, and `.settings-nav-sec:first-child { margin-top:6px }` is
meant to cancel that gap for _only the first_ group. But because each group is
wrapped in its own `<div>` (File 1), every `settings-nav-sec` is the first child
of its wrapper — so the `:first-child` rule matches **all three** headers and
they all collapse to `margin-top:6px`. The intended 36px separation never
applies to groups 2 and 3. That is why the groups look merged today.

### Conventions to match

- This is plain hand-written CSS in one global stylesheet — no CSS modules, no
  Tailwind for these classes. Match the existing terse, single-purpose rule
  style already in the file.
- **Divider convention**: existing dividers in this file use
  `border-top:1px solid var(--line)` with a little `padding-top`. The nav-rail
  footer is the exemplar — `src/renderer/src/theme/global.css:42`:
  `margin-top:6px; padding:8px 4px 2px; border-top:1px solid var(--line);`.
  Reuse `var(--line)` (the `#EAE6DE` hairline defined at
  `src/renderer/src/theme/global.css:4`), not a hard-coded color.
- Color tokens are CSS variables defined at the top of the file
  (`--line`, `--ink-soft`, `--accent-soft`, etc.). Never hard-code hex here.

## Commands you will need

| Purpose    | Command                                                                     | Expected on success |
| ---------- | --------------------------------------------------------------------------- | ------------------- |
| Typecheck  | `npm run typecheck`                                                         | exit 0, no errors   |
| Tests      | `npx vitest run src/renderer/src/components/settings/SettingsView.test.tsx` | all pass (5 tests)  |
| Full tests | `npm test`                                                                  | all pass            |

There is no lint script in `package.json`; do not invent one. There is no
automated visual/screenshot check — the visual result is confirmed by the human
reviewer running `npm run dev` (see Done criteria).

## Scope

**In scope** (the only files you may modify):

- `src/renderer/src/components/settings/SettingsView.tsx` — add one class name.
- `src/renderer/src/theme/global.css` — nav group + nav item rules.
- `docs/plans/README.md` — status row update at the end.

**Out of scope** (do NOT touch, even though they look related):

- The `NAV` constant, section IDs, icons, labels, or any section content/
  components (`GeneralSection`, `AppearanceSection`, etc.) — this is styling
  only.
- The content-panel styles (`.settings-panel`, `.setting-row*`, `.settings-seg`,
  the `Change…` / `Add folder…` `Button`s) — the user confirmed the change is
  the **left nav menu only**. Do not resize the action buttons or segmented
  controls.
- `.settings-header`, `.settings-back`, `.settings-title`, `.settings-content`.
- `SettingsView.test.tsx` — no test changes are required (see Test plan).

## Git workflow

- Branch: `advisor/053-settings-nav-section-separation` (do not work directly on
  `main`).
- Commit style is conventional commits — recent history uses e.g.
  `style(renderer): position block hover Ask AI button and reset spacing`.
  A fitting message: `style(settings): separate nav groups and slim nav items`.
- Do NOT push or open a PR unless the operator instructs it.

## Steps

### Step 1: Give each nav group wrapper a class

In `src/renderer/src/components/settings/SettingsView.tsx`, add the class
`settings-nav-group` to the per-group wrapper `<div>` (currently class-less) at
`src/renderer/src/components/settings/SettingsView.tsx:79`.

Change:

```tsx
        {NAV.map((grp) => (
          <div key={grp.group}>
```

to:

```tsx
        {NAV.map((grp) => (
          <div key={grp.group} className="settings-nav-group">
```

Leave everything else in the file unchanged.

**Verify**: `npm run typecheck` → exit 0, no errors.

### Step 2: Add group separation and remove the broken `:first-child` rule

In `src/renderer/src/theme/global.css`, replace the two `settings-nav-sec` rules
at lines 388-390:

```css
.settings-nav-sec {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.09em;
  color: var(--ink-soft);
  margin: 36px 14px 10px;
}
.settings-nav-sec:first-child {
  margin-top: 6px;
}
```

with a group-wrapper rule plus a simplified header rule. The wrapper handles
spacing/dividers between groups; the header no longer carries top margin (which
is what the broken `:first-child` rule was fighting):

```css
.settings-nav-group + .settings-nav-group {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--line);
}
.settings-nav-sec {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.09em;
  color: var(--ink-soft);
  margin: 0 14px 10px;
}
```

Notes:

- The `+ ` combinator means the first group gets no top border/margin (correct —
  it sits directly under the nav's own `28px` top padding). Groups 2 and 3 each
  get a hairline divider and breathing room above them.
- Do not keep a `.settings-nav-sec:first-child` rule — it is no longer needed and
  was the source of the bug.

**Verify**: `npm run typecheck` → exit 0 (CSS isn't typechecked, but this
confirms nothing else broke). Then visually confirm in Step 4.

### Step 3: Slim the nav item buttons a little

In `src/renderer/src/theme/global.css`, reduce the nav item size at lines
391-393. Change:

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
```

to:

```css
.settings-nav-item {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  text-align: left;
  font-family: var(--ui);
  font-size: 12.5px;
  color: var(--ink);
  padding: 8px 12px;
  border-radius: 8px;
  transition:
    background 0.12s,
    color 0.12s;
}
```

Only `gap`, `font-size`, `padding`, and `border-radius` change — a modest
reduction ("a little"), not a redesign. Do not touch the icon size (the `16px`
icons are set inline in the TSX and via `.settings-nav-item svg`), the hover/
`.on` states, the `+ .settings-nav-item { margin-top:2px }` rule, or the badge
rule.

**Verify**: `npm run typecheck` → exit 0.

### Step 4: Run the settings tests and confirm visually

**Verify (automated)**:
`npx vitest run src/renderer/src/components/settings/SettingsView.test.tsx`
→ all 5 tests pass. These assert nav items remain clickable by accessible name
(e.g. `Models & generation`, `Integrations`), so they confirm the buttons still
render and function after the style change.

**Verify (visual — for the reviewer)**: run `npm run dev`, open Settings (the
gear in the nav rail), and confirm: (a) the three groups _General / Preferences
/ Advanced_ are now visibly separated by a hairline divider, and (b) the nav
item buttons are a touch smaller/tighter than before, still legible and easy to
click. The selected item still shows the soft-accent highlight.

## Test plan

- **No new automated tests.** This is a visual/CSS change; the project has no
  visual-regression or CSS test harness, and adding one is out of scope. The
  existing `SettingsView.test.tsx` (5 tests) already exercises that nav items
  render and respond to clicks by accessible name — re-running it guards against
  the structural edit in Step 1 breaking the nav.
- Verification: `npx vitest run src/renderer/src/components/settings/SettingsView.test.tsx`
  → 5 passed.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `npm run typecheck` exits 0.
- [ ] `npx vitest run src/renderer/src/components/settings/SettingsView.test.tsx` → 5 passed.
- [ ] `npm test` exits 0 (no regression elsewhere).
- [ ] `git grep -n "settings-nav-sec:first-child" src/` returns **no matches**
      (the buggy rule is gone).
- [ ] `git grep -n "settings-nav-group" src/renderer/src/components/settings/SettingsView.tsx`
      returns the wrapper `<div>`.
- [ ] Only in-scope files are modified (`git status` shows just
      `SettingsView.tsx`, `global.css`, and `docs/plans/README.md`).
- [ ] `docs/plans/README.md` status row for plan 053 updated to DONE.
- [ ] Visual check (reviewer): group dividers visible; nav buttons slightly
      smaller; selected/hover states intact.

## STOP conditions

Stop and report back (do not improvise) if:

- The drift check shows either in-scope file changed since commit `634b5de` and
  the live code no longer matches the "Current state" excerpts (especially if
  the group wrapper `<div>` already has a class, or the nav CSS rules differ).
- The settings tests fail after the change and the failure is not an obvious
  selector issue you can trace to your edit.
- You find the per-group wrapper `<div>` is gone or the nav has been refactored
  to a different structure (e.g. a list/`<ul>` or a shared component) — the
  class hook in Step 1 assumes the `NAV.map(grp => <div>…)` shape.
- Satisfying the request appears to require touching any out-of-scope file
  (content panel, action buttons, segmented controls).

## Maintenance notes

For whoever owns this code next:

- The group separation now depends on the `settings-nav-group` class being
  present on each group wrapper in `SettingsView.tsx`. If the nav rendering is
  ever refactored (e.g. to a shared list component), carry that class — or its
  divider equivalent — forward, or the groups will merge visually again.
- The removed `.settings-nav-sec:first-child` rule was a no-op-turned-bug because
  of the wrapper-`<div>` structure. Don't reintroduce a `:first-child` reset for
  group spacing; the `.settings-nav-group + .settings-nav-group` combinator is
  the correct hook.
- Reviewer should scrutinize: that the first group has no stray top divider, that
  the divider color uses `var(--line)` (not a hard-coded hex), and that the
  smaller nav buttons still meet a comfortable click target (~32px tall at
  `8px 12px` padding + 16px icon) and stay legible.
- Deferred out of scope: resizing the content-panel action buttons / segmented
  controls. If that's wanted later, it's a separate change to `.settings-seg`
  and the `Button` `sm` usages.
