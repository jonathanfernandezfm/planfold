# Plan 001: Add hover states to "+ New plan" and "+ New folder" buttons

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat ab204a0..HEAD -- src/renderer/src/theme/global.css`
> If the in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `ab204a0`, 2026-06-25

## Why this matters

The rail's **+ New plan** button and the tree's **+ New folder** button currently have **no visible hover feedback**, so they feel inert compared to every other control in the app. The hover _is_ declared on the shared `Button` `ghost` variant, but it never paints because of a CSS cascade-layer interaction (explained below). The fix is a small, CSS-only change in one file that makes both buttons feel interactive and consistent with the app's existing hover idiom.

## Current state

### File roles

| File                                        | Role                                                                                             |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `src/renderer/src/theme/global.css`         | All design tokens and hand-written CSS classes. **Unlayered** — this is the only file to modify. |
| `src/renderer/src/App.tsx`                  | Renders `+ New plan` (line 196). Out of scope — do not touch.                                    |
| `src/renderer/src/components/VaultTree.tsx` | Renders `+ New folder` (line 359). Out of scope — do not touch.                                  |
| `src/renderer/src/ui/Button.tsx`            | Shared `Button`; the `ghost` variant declares the (defeated) hover. Out of scope.                |
| `src/renderer/src/theme/tailwind.css`       | Puts Tailwind utilities in `layer(utilities)`. Out of scope — this is the root cause, leave it.  |

### Why hover is currently missing (read before editing)

Both buttons render via the shared `Button` component with `variant="ghost"`:

- `src/renderer/src/App.tsx:196` — `<Button type="button" variant="ghost" className="newplan" onClick={newPlan}>+ New plan</Button>`
- `src/renderer/src/components/VaultTree.tsx:359` — `<Button type="button" variant="ghost" className="newfolder" onClick={() => setNewFolder(true)}>+ New folder</Button>`

The `ghost` variant (`src/renderer/src/ui/Button.tsx:12`) _does_ define a hover via Tailwind utilities:

```
ghost: 'border border-line bg-paper text-ink-soft hover:bg-[#F1EEE8] hover:text-ink',
```

But that hover never shows, because of **CSS cascade layers**:

- `src/renderer/src/main.tsx` imports `global.css` first, then `tailwind.css`.
- `tailwind.css` puts all utilities in `@import 'tailwindcss/utilities.css' layer(utilities)` (see `src/renderer/src/theme/tailwind.css:9`).
- The `.newplan` and `.newfolder` rules in `global.css` are **unlayered**.
- **Unlayered CSS always wins over layered CSS, regardless of specificity.** So the unlayered `.newplan { background:none }` / `.newfolder { all:unset; color:var(--ink-soft) }` defeats the layered `hover:bg-[#F1EEE8] hover:text-ink` from the ghost variant.

Therefore the fix must live in **`global.css`** (unlayered), where it will reliably win. Do not try to fix this by changing the Button variant or adding Tailwind classes — they would lose to the layer cascade.

### Current rules to modify

`src/renderer/src/theme/global.css:67-69`:

```css
.newplan {
  margin: 8px 6px 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 1px dashed var(--line);
  border-radius: 9px;
  color: var(--ink-soft);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  background: none;
  width: calc(100% - 12px);
  font-family: var(--ui);
}
```

`src/renderer/src/theme/global.css:112`:

```css
.newfolder {
  all: unset;
  cursor: pointer;
  margin: 8px 8px 0;
  font-size: 12px;
  color: var(--ink-soft);
}
```

### The app's established hover idiom (match this)

Existing hover rules in the same file use a warm grey fill + darker ink:

- `src/renderer/src/theme/global.css:128` — `.ctl:hover { background:#F1EEE8; color:var(--ink); }`
- `src/renderer/src/theme/global.css:163` — `.trow:hover { background:#F1EEE8; }`

Use the same `#F1EEE8` background and `var(--ink)` text so the new hovers feel native (these are the exact values the ghost variant intended).

## Commands you will need

| Purpose   | Command          | Expected on success       |
| --------- | ---------------- | ------------------------- |
| Typecheck | `pnpm typecheck` | exit 0, no errors         |
| Tests     | `pnpm test`      | all pass                  |
| Dev       | `pnpm dev`       | app opens, no console err |

## Scope

**In scope** (the only file you should modify):

- `src/renderer/src/theme/global.css`

**Out of scope** (do NOT touch, even though they look related):

- `src/renderer/src/App.tsx` and `src/renderer/src/components/VaultTree.tsx` — no markup, text, `className`, `aria-label`, or handler changes. The button text stays exactly `+ New plan` and `+ New folder`.
- `src/renderer/src/ui/Button.tsx` — do not modify the `ghost` variant or any cva config.
- `tailwind.css` / the layer setup — leave the cascade-layer architecture as-is.
- Any other rule in `global.css` other than adding the two `:hover` blocks (and their paired `transition` lines) described below.

## Git workflow

- Branch: `fix/newplan-newfolder-hover`
- Commit style: conventional commits (matches `git log`), e.g. `fix(ui): add hover states to new-plan and new-folder buttons`.
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Add a hover rule for `.newplan`

In `src/renderer/src/theme/global.css`, immediately **after** the existing `.newplan { ... }` block (the one ending at line 69), add:

```css
.newplan {
  transition:
    background 0.12s ease,
    color 0.12s ease,
    border-color 0.12s ease;
}
.newplan:hover {
  background: #f1eee8;
  color: var(--ink);
  border-color: var(--ink-soft);
}
```

Rationale:

- `background` + `color` match `.ctl:hover` / `.trow:hover`.
- `border-color:var(--ink-soft)` gives the dashed border a subtle lift on hover (the button keeps its `1px dashed` style from the base rule — only the color changes).
- The `transition` line makes the change smooth, consistent with other animated surfaces (e.g. `.composer-field` transitions at `global.css:119`). It is additive and safe.

**Verify**: `pnpm typecheck` → exit 0 (CSS-only change does not affect types; run it to confirm the build chain is healthy).

### Step 2: Add a hover rule for `.newfolder`

`.newfolder` uses `all:unset`, so it renders as a minimal text link rather than a filled button. Keep its hover minimal — a text-color change only (no background fill, to preserve its lightweight look).

Immediately **after** the existing `.newfolder { ... }` rule (line 112), add:

```css
.newfolder {
  transition: color 0.12s ease;
}
.newfolder:hover {
  color: var(--ink);
}
```

> If a filled hover (matching `.newplan`) is preferred for visual consistency, that is an acceptable alternative: `.newfolder:hover { background:#F1EEE8; color:var(--ink); border-radius:7px; padding:2px 6px; margin:8px 8px 0; }`. **Default to the minimal text-only version above** unless told otherwise — the `.newfolder` button is intentionally understated in the current design.

**Verify**: `pnpm typecheck` → exit 0.

## Test plan

No new automated tests. This is a presentational hover state; the project has no CSS/visual-regression harness, and the existing component tests already assert the buttons render and are clickable (the `+ New folder` query at `src/renderer/src/components/VaultTree.test.tsx:112` and the `+ New plan` query in `App.test.tsx`). Adding a unit test for a `:hover` pseudo-class would not meaningfully exercise the behavior under jsdom.

**Manual verification** (the real done criterion) — run `pnpm dev`:

- Hover **+ New plan** in the left rail → background fills warm grey (`#F1EEE8`), text darkens to `--ink`, dashed border darkens slightly, with a smooth ~120ms transition.
- Hover **+ New folder** at the bottom of the tree → text color darkens to `--ink` smoothly.
- Move the cursor off → both return to their resting state.

**Verify**: `pnpm test` → all pass, same test count as before.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `.newplan:hover` and `.newfolder:hover` rules exist in `global.css` using the `#F1EEE8` / `var(--ink)` idiom.
- [ ] `pnpm typecheck` exits 0.
- [ ] `pnpm test` passes with the same test count as before.
- [ ] Manual hover check confirms visible, smooth feedback on both buttons.
- [ ] No `.tsx` file changed; only `src/renderer/src/theme/global.css` is modified (`git status`).
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- When you open `global.css`, the `.newplan` rule already has a `:hover` block, or the line numbers/contents differ materially from the excerpts in "Current state" (the file may have drifted past commit `ab204a0`). The change depends on those two specific rules existing in roughly their documented form.
- A step's verification fails twice after a reasonable fix attempt.
- The fix appears to require touching any file outside `global.css`.

## Maintenance notes

- The root cause is the **cascade-layer interaction**: `global.css` is unlayered and beats Tailwind's `layer(utilities)`. Any future "the Button variant's Tailwind hover/styles aren't applying to a `.newplan`/`.newfolder`-style element" symptom traces back to this. If the project later migrates `global.css` into a layer (or removes these legacy `.newplan`/`.newfolder` overrides in favor of pure `Button` variants), these hover rules become redundant and should be removed along with the base rules.
- If `#F1EEE8` is ever tokenized (e.g. into a `--hover` CSS variable — see Plan 002, which introduces `--hover-bg`), update `.newplan:hover`, `.newfolder:hover`, `.ctl:hover`, and `.trow:hover` together — they intentionally share the same value.
