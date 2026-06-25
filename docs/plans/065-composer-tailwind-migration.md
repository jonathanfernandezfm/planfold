# Plan 065: Migrate the Composer surface from global CSS to Tailwind utilities

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 634b5de..HEAD -- src/renderer/src/components/Composer.tsx src/renderer/src/theme/global.css`
> If either file changed since this plan was written (Plan 063 will have
> edited `Composer.tsx`), compare the "Current state" excerpts against the
> live code before proceeding.

## Status

- **Priority**: P3
- **Effort**: M
- **Risk**: MED (visual; tests don't assert pixel styling — see STOP conditions)
- **Depends on**: `061-single-source-of-truth-design-tokens.md` (tokens bridged) and `063-single-select-primitive.md` (Composer's model/effort pickers already migrated to `<SingleSelect>`, so this plan does not touch them)
- **Category**: migration / refactor
- **Planned at**: commit `634b5de`, 2026-06-25

## Why this matters

The Composer (the command bar at the bottom of the workspace) is one of the
app's most important surfaces, yet it is styled entirely by a block of global
classnames in `global.css` (`.composer-bar`, `.composer-field`, `.composer-text`,
`.composer-tools`, `.composer-controls`, `.ctl`, `.popover-add`, `.composer-send`,
…). This is part of the broader "Tailwind ends at the library" problem (Plan 062
finding UI-02/UI-03): the `<Button variant="primary" className="composer-send">`
has its variant _fully overridden_ by the `.composer-send` global rules,
undermining the variant system. This plan converts every Composer-specific
classname to Tailwind utility classes (referencing the same bridged tokens) and
deletes the corresponding CSS block, so the Composer is styled by the same
system as the `@ui` library. It is scoped to ONE file plus its CSS, so it is
safe to land independently of the other surface migrations (066/067).

## Current state

> **Plan 063 dependency**: by the time you start this, Plan 063 should have
> replaced Composer's model + effort `<DropdownMenu>` blocks (lines ~89-120)
> with `<SingleSelect>`. Those two pickers are NOT touched by this plan. The
> classes migrated here are the _Composer chrome_ only. Re-confirm the live
> `Composer.tsx` before editing.

The Composer chrome markup today (`src/renderer/src/components/Composer.tsx:72-154`)
uses these global classes (CSS in `src/renderer/src/theme/global.css:204-229`):

```css
.composer-bar {
  position: sticky;
  bottom: 0;
  width: 100%;
  padding: 14px 28px 18px;
  background: linear-gradient(180deg, var(--paper-transparent), var(--paper) 34%);
}
.composer-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 12px 10px;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 16px;
  box-shadow: var(--shadow-composer);
  transition:
    box-shadow 0.15s,
    border-color 0.15s;
}
.composer-field:focus-within {
  border-color: var(--focus-border);
  box-shadow: var(--shadow-composer-focus);
}
.composer-field.busy {
  opacity: 0.75;
}
.composer-text {
  border: none;
  outline: none;
  resize: none;
  width: 100%;
  min-height: 24px;
  max-height: 200px;
  font-family: var(--ui);
  font-size: 15px;
  line-height: 1.5;
  color: var(--ink);
  background: transparent;
  padding: 4px 6px;
}
.composer-tools {
  display: flex;
  align-items: center;
  gap: 8px;
}
.composer-controls {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  flex-wrap: wrap;
}
.ctl {
  font-family: var(--ui);
  font-size: 12px;
  color: var(--ink-soft);
  background: var(--rail-bg);
  border: 1px solid var(--line);
  border-radius: 999px;
  padding: 5px 11px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.ctl:hover {
  background: var(--hover-bg);
  color: var(--ink);
}
.ctl-caret {
  font-size: 9px;
  opacity: 0.6;
} /* unused in Composer after 063; leave the CSS rule (Plan 068) */
.popover-wide {
  min-width: 260px;
}
.popover-dir {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 8px;
  font-family: var(--mono);
  font-size: 11px;
  color: var(--ink-soft);
}
.popover-dir-path {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.popover-dir button {
  color: var(--ink-soft);
  padding: 0 4px;
}
.popover-add {
  color: var(--accent) !important;
  font-weight: 500;
  border-top: 1px solid var(--line);
  margin-top: 3px;
  padding-top: 8px !important;
}
.composer-send {
  font-family: var(--ui);
  font-size: 13px;
  font-weight: 600;
  padding: 8px 18px;
  border: none;
  border-radius: 999px;
  background: var(--accent);
  color: white;
  cursor: pointer;
  transition:
    opacity 0.15s,
    transform 0.05s;
}
.composer-send:hover:not(:disabled) {
  opacity: 0.92;
}
.composer-send:active:not(:disabled) {
  transform: translateY(1px);
}
.composer-send:disabled {
  opacity: 0.4;
  cursor: default;
}
```

The Context popover markup using the popover classes (`Composer.tsx:121-146`):

```tsx
<Popover>
  <PopoverTrigger asChild>
    <Button type="button" variant="ghost" size="sm" className="ctl">
      + Context{contextDirs.length ? ` (${contextDirs.length})` : ''}
    </Button>
  </PopoverTrigger>
  <PopoverContent className="popover-wide">
    {contextDirs.map((d) => (
      <div key={d} className="popover-dir">
        <span className="popover-dir-path">{d}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Remove ${d}`}
          onClick={() => removeDir(d)}
        >
          ×
        </Button>
      </div>
    ))}
    <Button type="button" variant="ghost" size="sm" className="popover-add" onClick={addDir}>
      Add folder…
    </Button>
  </PopoverContent>
</Popover>
```

The send button (`Composer.tsx:148`): `<Button type="button" className="composer-send" disabled={!canSubmit} onClick={submit}>`.

**Conventions to honor:**

- The `@ui` components (`Button`, `Textarea`, `Popover`, `PopoverContent`) already
  use `cn()` to merge classes — a utility you pass via `className` _overrides_
  the component's default for the same property (tailwind-merge resolves
  conflicts). So `.popover-add`'s `!important` is **not** needed when expressed
  as utilities on the `<Button>` — just list the utilities, `cn()` wins.
- Token mapping (bridged by Plan 061): `var(--card)`→`bg-card`;
  `var(--line)`→`border-line`; `var(--ink)`→`text-ink`; `var(--ink-soft)`→`text-ink-soft`;
  `var(--ui)`→`font-ui`; `var(--accent)`→`bg-accent`/`text-accent`;
  `var(--paper)`→`bg-paper`. Non-bridged tokens stay as arbitrary values:
  `var(--rail-bg)`→`bg-[var(--rail-bg)]`; `var(--hover-bg)`→`bg-[var(--hover-bg)]`;
  `var(--shadow-composer)`→`shadow-[var(--shadow-composer)]`;
  `var(--paper-transparent)`→ used in a gradient arbitrary value.
- `Textarea` already provides base input styling (see `src/renderer/src/ui/Textarea.tsx`); pass Composer's specifics via `className`.

## Commands you will need

| Purpose   | Command                                                                                                                                                       | Expected on success |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Typecheck | `npm run typecheck`                                                                                                                                           | exit 0              |
| Tests     | `npm test`                                                                                                                                                    | all pass            |
| Composer  | `npm test -- src/renderer/src/components/Composer.test.tsx`                                                                                                   | pass (6)            |
| Build     | `npm run build`                                                                                                                                               | exit 0              |
| Grep      | `rg -n "composer-bar\|composer-field\|composer-text\|composer-tools\|composer-controls\|\bctl\b\|popover-wide\|popover-dir\|popover-add\|composer-send" src/` | (confirm removal)   |

## Scope

**In scope**:

- `src/renderer/src/components/Composer.tsx` — replace every Composer-specific global classname with Tailwind utilities via `className`/`cn()`.
- `src/renderer/src/theme/global.css` — delete the Composer CSS block (lines ~204-229): `.composer-bar`, `.composer-field`, `.composer-field:focus-within`, `.composer-field.busy`, `.composer-text`, `.composer-tools`, `.composer-controls`, `.ctl`, `.ctl:hover`, `.popover-wide`, `.popover-dir`, `.popover-dir-path`, `.popover-dir button`, `.popover-add`, `.composer-send` + its `:hover`/`:active`/`:disabled` rules. **Keep `.ctl-caret`** (Plan 068 owns it) unless `rg "ctl-caret" src/` shows zero references app-wide — then it may also go.

**Out of scope** (do NOT touch):

- The model + effort `<SingleSelect>` pickers (Plan 063 owns them).
- `src/renderer/src/ui/*` — the library is already Tailwind; do not re-style `Popover`/`Textarea`/`Button` here.
- Other surfaces (rail/VaultTree = Plan 066; Settings = Plan 067).
- Any color value. Any behavior.

## Git workflow

- Branch: `advisor/065-composer-tailwind`
- Commit per logical unit. Conventional messages:
  - `refactor(composer): style composer chrome with Tailwind utilities`
  - `chore(theme): drop Composer global CSS rules`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Rewrite the Composer chrome with Tailwind classes

In `src/renderer/src/components/Composer.tsx`, replace the global classNames.
Target markup (the className strings are the migrated values — keep all the
existing JSX structure, props, handlers, and the `<SingleSelect>` pickers from
063 exactly as they are; only `className`s change):

Outer bar:

```tsx
<div className="sticky bottom-0 w-full bg-[linear-gradient(180deg,var(--paper-transparent),var(--paper)_34%)] px-7 pb-[18px] pt-[14px]">
```

Field (replace `'composer-field' + (busy ? ' busy' : '')` with a `cn()` call —
`cn` is exported from `@ui`; add it to the import):

```tsx
<div className={cn(
  'flex flex-col gap-2 rounded-2xl border border-line bg-card px-3 pb-2.5 pt-3 shadow-[var(--shadow-composer)] transition-shadow duration-150',
  'focus-within:border-[var(--focus-border)] focus-within:shadow-[var(--shadow-composer-focus)]',
  busy && 'opacity-75'
)}>
```

(`gap-2` = 8px; `px-3`=12px; `pb-2.5`=10px; `pt-3`=12px; `rounded-2xl`=16px. Match the original values.)

Textarea:

```tsx
<Textarea
  ref={taRef}
  className="w-full min-h-[24px] max-h-[200px] resize-none border-none bg-transparent p-1.5 font-ui text-[15px] leading-[1.5] text-ink outline-none"
  rows={1}
  /* …rest unchanged… */
/>
```

(`p-1.5` ≈ 6px vs original `4px 6px` — to match exactly use `px-1.5 py-1`. Prefer `px-1.5 py-1`.)

Tools / controls:

```tsx
<div className="flex items-center gap-2">
  <div className="flex flex-1 flex-wrap items-center gap-1.5">
    {/* SingleSelect model (063) */}
    {/* SingleSelect effort (063) */}
    {/* Context popover below */}
  </div>
  {/* send button */}
</div>
```

Context trigger (`.ctl` → utilities on the ghost Button):

```tsx
<Button
  type="button"
  variant="ghost"
  size="sm"
  className="bg-[var(--rail-bg)] gap-1.5 px-[11px] py-[5px] font-ui text-xs text-ink-soft hover:bg-[var(--hover-bg)] hover:text-ink"
>
  + Context{contextDirs.length ? ` (${contextDirs.length})` : ''}
</Button>
```

Popover content (`.popover-wide`):

```tsx
<PopoverContent className="min-w-[260px]">
```

Each dir row (`.popover-dir` + `.popover-dir-path`):

```tsx
<div key={d} className="flex items-center gap-2 px-2 py-1 font-mono text-[11px] text-ink-soft">
  <span className="flex-1 overflow-hidden text-ellipsis whitespace-nowrap">{d}</span>
  <Button
    type="button"
    variant="ghost"
    size="icon"
    aria-label={`Remove ${d}`}
    className="px-1 text-ink-soft"
    onClick={() => removeDir(d)}
  >
    ×
  </Button>
</div>
```

Add-folder button (`.popover-add` — `!important` not needed; `cn()`/tailwind-merge on `<Button>` resolves conflicts in favor of the later utilities):

```tsx
<Button
  type="button"
  variant="ghost"
  size="sm"
  className="mt-[3px] border-t border-line pt-2 font-medium text-accent"
  onClick={addDir}
>
  Add folder…
</Button>
```

Send button (`.composer-send` → `variant="primary"` + utilities; primary already gives `bg-accent text-white rounded-full`, so we only tune padding/font-weight and add the press transition):

```tsx
<Button
  type="button"
  variant="primary"
  className="bg-accent px-[18px] py-2 font-semibold transition active:translate-y-px disabled:cursor-default disabled:opacity-40"
  disabled={!canSubmit}
  onClick={submit}
>
  {submitLabel}
</Button>
```

(`hover:opacity-90` already comes from the primary variant; `active:translate-y-px` replaces the old `transform:translateY(1px)` on `:active`.)

Add `cn` to the `@ui` import line: `import { …, cn, … } from '@ui'` (it is exported from `@ui` per `src/renderer/src/ui/index.ts:1`).

**Verify**: `npm run typecheck` → exit 0. `npm test -- src/renderer/src/components/Composer.test.tsx` → PASS (6). If a test asserted on a class string like `composer-field`/`composer-send`, update it to assert behavior (text/role) — do not keep a dead class assertion.

### Step 2: Delete the Composer CSS block from `global.css`

**Verify first**: `rg -n "composer-bar|composer-field|composer-text|composer-tools|composer-controls|popover-wide|popover-dir|popover-add|composer-send" src/renderer/src/` → should return **no matches** (all migrated in Step 1). If any remain, stop and finish the migration before deleting CSS.

Then delete the listed rules from `src/renderer/src/theme/global.css` (lines ~204-229, the block from the `/* ===== Composer (command bar) ===== */` comment through `.composer-send:disabled`). Keep `.ctl-caret` unless Step 1's grep showed it unused app-wide.

**Verify**: `npm run typecheck` → exit 0. `npm test` → all pass. `npm run build` → exit 0.

### Step 3: Visual confirmation (required — tests don't check pixels)

`npm run dev` and confirm the Composer looks identical in both light and dark:
the gradient bar, the card with its shadow that strengthens + border tints on
focus, the busy/dimmed state, the context control pill, the context popover
(dir rows + accent "Add folder…" row), and the send button (incl. hover dim and
press-nudge). Open a plan and start typing to exercise `busy`.

**Verify**: no visible regression vs. the pre-change UI in either theme.

## Test plan

- Existing `Composer.test.tsx` (6 tests) stays green; port any class-based query to behavior/role.
- No new test — styling migration, behavior unchanged.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0.
- [ ] `npm run build` exits 0.
- [ ] No Composer-chrome global classname remains in `Composer.tsx`: `rg -n "composer-bar|composer-field|composer-text|composer-tools|composer-controls|popover-wide|popover-dir|popover-add|composer-send" src/renderer/src/components/Composer.tsx` → no matches.
- [ ] The Composer CSS block is deleted from `global.css` (only `.ctl-caret` may remain).
- [ ] Visual parity confirmed in light + dark (Step 3).
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- The live `Composer.tsx` does not match the excerpts — most likely because Plan
  063 hasn't landed or landed differently. **This plan requires 063 first.** If
  063 is not merged, stop and execute 063 before this one.
- A utility class cannot reproduce a CSS value (e.g. the `linear-gradient` with a
  `_34%` color stop does not compile as an arbitrary value) — report the exact
  failing class; fall back to a small inline `style` only for that one property
  and note it for follow-up.
- A visual regression you cannot resolve appears (the gradient, shadow, or focus
  ring looks wrong) — report with a description; do not ship a visibly broken
  Composer.
- A test depends on a removed class string in a way that can't be ported to a
  behavior assertion without weakening it — report the assertion.

## Maintenance notes

- After this lands the Composer is styled like the `@ui` library — future
  Composer tweaks are utility classes, not new `global.css` rules.
- The `.ctl-caret` CSS is intentionally left; Plan 068 sweeps remaining glyph
  usage and can retire it then if app-wide grep is clean.
- If the `<Button>` primary variant is ever re-tuned, the send button here picks
  it up automatically (that is the point — no more `.composer-send` override).
- Reviewer: focus on the focus-within shadow/border transition and the busy
  opacity — those are the easiest to regress.
