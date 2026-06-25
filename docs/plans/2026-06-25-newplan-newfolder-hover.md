# Add hover states to "+ New plan" and "+ New folder" buttons

**Written against commit:** `ab204a0`
**Status:** TODO
**Effort:** S
**Risk:** Low (CSS-only, no DOM/markup/behavior changes)

---

## Goal

The rail's **+ New plan** button and the tree's **+ New folder** button currently have **no visible hover feedback**. Add a hover state to each that matches the app's existing hover idiom, so they feel interactive like every other control.

This is a **CSS-only** change in one file: `src/renderer/src/theme/global.css`. Do not touch any `.tsx` file.

---

## Background: why hover is currently missing (read this before editing)

Both buttons are rendered with the shared `Button` component using `variant="ghost"`:

- `src/renderer/src/App.tsx:196` — `<Button type="button" variant="ghost" className="newplan" onClick={newPlan}>+ New plan</Button>`
- `src/renderer/src/components/VaultTree.tsx:359` — `<Button type="button" variant="ghost" className="newfolder" onClick={() => setNewFolder(true)}>+ New folder</Button>`

The `ghost` variant (`src/renderer/src/ui/Button.tsx:12`) *does* define a hover via Tailwind utilities:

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
.newplan { margin:8px 6px 0; display:flex; align-items:center; gap:8px; padding:8px 10px;
  border:1px dashed var(--line); border-radius:9px; color:var(--ink-soft); font-size:12.5px;
  font-weight:500; cursor:pointer; background:none; width:calc(100% - 12px); font-family:var(--ui); }
```

`src/renderer/src/theme/global.css:112`:

```css
.newfolder { all:unset; cursor:pointer; margin:8px 8px 0; font-size:12px; color:var(--ink-soft); }
```

### The app's established hover idiom (match this)

Existing hover rules in the same file use a warm grey fill + darker ink:

- `src/renderer/src/theme/global.css:128` — `.ctl:hover { background:#F1EEE8; color:var(--ink); }`
- `src/renderer/src/theme/global.css:163` — `.trow:hover { background:#F1EEE8; }`

Use the same `#F1EEE8` background and `var(--ink)` text so the new hovers feel native (these are the exact values the ghost variant intended).

---

## Steps

### Step 1 — Add a hover rule for `.newplan`

In `src/renderer/src/theme/global.css`, immediately **after** the existing `.newplan { ... }` block (the one ending at line 69), add:

```css
.newplan { transition:background .12s ease, color .12s ease, border-color .12s ease; }
.newplan:hover { background:#F1EEE8; color:var(--ink); border-color:var(--ink-soft); }
```

Rationale:
- `background` + `color` match `.ctl:hover` / `.trow:hover`.
- `border-color:var(--ink-soft)` gives the dashed border a subtle lift on hover (the button keeps its `1px dashed` style from the base rule — only the color changes).
- The `transition` line makes the change smooth, consistent with other animated surfaces (e.g. `.composer-field` transitions at `global.css:119`). It is additive and safe.

### Step 2 — Add a hover rule for `.newfolder`

`.newfolder` uses `all:unset`, so it renders as a minimal text link rather than a filled button. Keep its hover minimal — a text-color change only (no background fill, to preserve its lightweight look).

Immediately **after** the existing `.newfolder { ... }` rule (line 112), add:

```css
.newfolder { transition:color .12s ease; }
.newfolder:hover { color:var(--ink); }
```

> If a filled hover (matching `.newplan`) is preferred for visual consistency, that is an acceptable alternative: `.newfolder:hover { background:#F1EEE8; color:var(--ink); border-radius:7px; padding:2px 6px; margin:8px 8px 0; }`. **Default to the minimal text-only version above** unless told otherwise — the `.newfolder` button is intentionally understated in the current design.

---

## Out of scope — do NOT touch

- `src/renderer/src/App.tsx` and `src/renderer/src/components/VaultTree.tsx` — no markup, text, `className`, `aria-label`, or handler changes. The button text stays exactly `+ New plan` and `+ New folder`.
- `src/renderer/src/ui/Button.tsx` — do not modify the `ghost` variant or any cva config.
- `tailwind.css` / the layer setup — leave the cascade-layer architecture as-is.
- Any other rule in `global.css` other than adding the two `:hover` blocks (and their paired `transition` lines) described above.

---

## Verification

Run from the repo root:

1. **Typecheck** (should pass; CSS-only change does not affect types):
   ```
   npm run typecheck
   ```
   Expected: exits 0, no errors.

2. **Tests** (should remain green — no DOM/text changed, so the queries `getByRole('button', { name: '+ New folder' })` in `src/renderer/src/components/VaultTree.test.tsx:112` and the `+ New plan` query in `App.test.tsx` still match):
   ```
   npm test
   ```
   Expected: all tests pass, same count as before the change.

3. **Manual visual check** (the real done criterion):
   ```
   npm run dev
   ```
   - Hover **+ New plan** in the left rail → background fills warm grey (`#F1EEE8`), text darkens to `--ink`, dashed border darkens slightly, with a smooth ~120ms transition.
   - Hover **+ New folder** at the bottom of the tree → text color darkens to `--ink` smoothly.
   - Move the cursor off → both return to their resting state.

---

## Done criteria

- [ ] `.newplan:hover` and `.newfolder:hover` rules exist in `global.css` using the `#F1EEE8` / `var(--ink)` idiom.
- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` passes with the same test count as before.
- [ ] Manual hover check confirms visible, smooth feedback on both buttons (per Verification step 3).
- [ ] No `.tsx` file changed; only `src/renderer/src/theme/global.css` is modified.

---

## Test plan

No new automated tests. This is a presentational hover state; the project has no CSS/visual-regression harness, and the existing component tests already assert the buttons render and are clickable. Verification is the manual hover check (Verification step 3). Adding a unit test for a `:hover` pseudo-class would not meaningfully exercise the behavior under jsdom.

---

## Maintenance note

- The root cause is the **cascade-layer interaction**: `global.css` is unlayered and beats Tailwind's `layer(utilities)`. Any future "the Button variant's Tailwind hover/styles aren't applying to a `.newplan`/`.newfolder`-style element" symptom traces back to this. If the project later migrates `global.css` into a layer (or removes these legacy `.newplan`/`.newfolder` overrides in favor of pure `Button` variants), these hover rules become redundant and should be removed along with the base rules.
- If `#F1EEE8` is ever tokenized (e.g. into a `--hover` CSS variable), update `.newplan:hover`, `.newfolder:hover`, `.ctl:hover`, and `.trow:hover` together — they intentionally share the same value.

---

## Escape hatch

If, when you open `global.css`, the `.newplan` rule already has a `:hover` block, or the line numbers/contents differ materially from the excerpts above (the file may have drifted past commit `ab204a0`), **STOP and report what you found** instead of guessing where to insert. The change depends on those two specific rules existing in roughly their documented form.
