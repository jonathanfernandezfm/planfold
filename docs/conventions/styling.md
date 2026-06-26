# Styling convention

**Tailwind utilities are the mandatory styling mechanism for this app.** New
component styling MUST be written as Tailwind utility classes in JSX. Adding new
selectors to `global.css` for component styling is not allowed — see the narrow
fallback list below for the only exceptions.

This is enforced by review, not tooling. If you are tempted to write a new CSS
class, re-read the fallback list; if it does not apply, use utilities.

## How theming works

Design tokens are defined **once** as CSS custom properties in
`src/renderer/src/theme/global.css`:

- `:root { … }` holds the light values.
- `html[data-theme='dark'] { … }` overrides them for dark mode.

`src/renderer/src/theme/tailwind.css` maps every token into a Tailwind namespace
with `@theme inline`, e.g. `--color-paper: var(--paper)`. Because each utility
resolves to the underlying CSS variable, the `data-theme='dark'` overrides
cascade into every utility automatically.

**Consequence: there are no `dark:` variants anywhere in the app.** Write
`bg-paper`, not `bg-white dark:bg-zinc-900`. Dark mode is free.

## Rules

1. **Style with utilities in JSX.** No new component selectors in `global.css`.
2. **Use theme tokens, never raw values, for anything themeable.**
   - Color: `bg-paper`, `text-ink-soft`, `border-line`, `text-danger`,
     `bg-thinking-bg`, `border-accent-ring`, … (full list below).
   - Font: `font-ui`, `font-read`, `font-mono`.
   - Shadow: `shadow-composer`, `shadow-popover`, `shadow-dialog`.
   - Animation: `animate-dot-pulse`, `animate-spark-twinkle`, `animate-blink`, …
   - Never put a raw hex/rgb in JSX. Never use `[var(--token)]` arbitrary
     utilities when a named token exists — add the token to `tailwind.css`
     instead (this is being phased in; older `[var(--x)]` usages are migrated as
     their components are touched).
3. **No `dark:` variants.** Dark mode is handled by the token layer.
4. **No `@apply`.** It just relocates the problem back into CSS. Compose
   utilities in JSX; extract a component or a `cn(...)` helper for repetition.
5. **Conditional classes** use `cn(...)` from `src/renderer/src/ui/lib/cn.ts`
   (clsx + tailwind-merge), so later classes win over earlier ones.
6. **Arbitrary values are fine for one-off, non-themeable geometry** that has no
   token and never will (`w-[7px]`, `max-w-[720px]`, `tracking-[0.08em]`,
   `text-[12.5px]`). Prefer the standard scale (`gap-2`, `px-7`, `text-xs`) when
   it matches exactly.

## The CSS fallback list (the only things allowed in `global.css`)

Tailwind genuinely cannot express some things. These — and only these — stay in
`global.css`, each with a comment saying why:

- **Token definitions** — `:root` and `html[data-theme='dark']` variable blocks.
- **Font `@import`** — the Google Fonts import at the top of the file.
- **`@keyframes` bodies** — animations are registered as `animate-*` tokens in
  `tailwind.css`, but the keyframes themselves must live in CSS.
- **Pseudo-element `content` animation** — e.g. `.loading-dots::after`, which
  cycles `content: '.' / '..' / '...'`. Utilities cannot animate `content`.
- **`-webkit-app-region: drag`** on the Electron titlebar.
- **The base reset** — `* { box-sizing }`, `body { … }`.
- **Rendered-markdown prose styling** — descendant selectors targeting HTML
  produced by the markdown renderer (which cannot receive utility classes).
- **Custom scrollbar chrome** — the global `::-webkit-scrollbar` rule (thin
  theme-aware thumb). Tailwind has no utility for these pseudo-elements and they
  must apply to scroll containers the app doesn't render (Radix portals, browser
  overflow). Theme-aware via `color-mix` on `--ink`; do **not** add
  `scrollbar-color`/`scrollbar-width` — in Chromium they disable the webkit rules.

When you add a fallback rule, add a one-line comment explaining which bullet it
falls under.

## Adding a new token

1. Add the CSS variable to **both** `:root` and `html[data-theme='dark']` in
   `global.css`.
2. Map it in `tailwind.css` under the right `@theme inline` namespace
   (`--color-*`, `--font-*`, `--shadow-*`, `--animate-*`).
3. Use the resulting utility (`bg-foo`, `shadow-foo`, …) in JSX.

For a new animation, also add the `@keyframes` body to `global.css` (under the
keyframes section) and register `--animate-foo: foo …` in `tailwind.css`.

## Reference example

`RunStatusBar.tsx`, `InlineActivity.tsx`, and `StreamingPlanView.tsx` are the
canonical migrated components — read them for the expected style.

## Migration status

Styling is being migrated from `global.css` to utilities in phases. Tailwind is
mandatory for all new code as of this convention. Remaining component selectors
in `global.css` are legacy and are removed as each area is migrated:

- [x] Foundation: full token map, keyframe registration, run-status / inline
      activity / streaming view.
- [x] Shell & layout (`App`, `TitleBar`, `WorkspaceHeader`, `VaultTree`,
      `Composer`).
- [x] Plan blocks (`components/blocks/*`).
- [x] UI kit (`ui/*`).
- [x] Settings, dialogs, popovers — dead selectors removed (`global.css` is now
      tokens + keyframes + the documented fallback set only).

Remaining `global.css` content is intentionally the fallback set: token
definitions, base reset, keyframes, the `loading-dots` pseudo-element, the
`-webkit-app-region` drag rules, the Radix collapsible animation, the `.rstat`
status dots, and rendered-markdown prose (`.prose*`, `.callout-body*`,
`.editable-inline*`).
