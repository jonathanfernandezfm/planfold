# Planfold UI Component Library — Design

**Date:** 2026-06-25
**Status:** Approved (brainstorming)

## Goal

Establish a reusable, in-app component library that wraps Radix UI primitives, styled
with Tailwind v4 + class-variance-authority (cva), while preserving Planfold's existing
paper/ink aesthetic. Deliver five components (Button, DropdownMenu, ContextMenu, Dialog,
Tooltip) and prove integration by migrating one real usage (Composer's model & effort
popovers).

## Context

- **Stack:** Electron + React 18 + TypeScript + `electron-vite` (Vite 5). Tests via Vitest
  - `@testing-library/react` (jsdom for `*.tsx`).
- **Current styling:** A single `src/renderer/src/theme/global.css` with a `:root` block of
  CSS custom-property design tokens (`--paper`, `--ink`, `--ink-soft`, `--line`, `--card`,
  `--accent`, `--accent-soft`, `--doing`, `--done`, `--todo`, fonts `--ui`/`--read`/`--mono`).
  Components attach global classnames.
- **Hand-rolled primitives today:** Composer model/effort/context popovers (`Composer.tsx`),
  VaultTree dropdown `.menu` and right-click `.ctxmenu` (`VaultTree.tsx`), task checkboxes
  (`TaskList.tsx`).
- **Existing alias:** `@shared` → `src/shared`, registered in `electron.vite.config.ts`,
  `vitest.config.ts`, and `tsconfig.web.json`.
- **CSS entry:** `theme/global.css` is imported once in `src/renderer/src/main.tsx`.

## Decisions (from brainstorming)

| Decision               | Choice                                                                              |
| ---------------------- | ----------------------------------------------------------------------------------- |
| Styling strategy       | Tailwind CSS                                                                        |
| Tailwind version       | v4 (CSS-first `@theme`, `@tailwindcss/vite` plugin, no JS config)                   |
| Authoring pattern      | shadcn-style: Radix wrappers + cva + `cn()` (clsx + tailwind-merge)                 |
| Radix packaging        | Individual `@radix-ui/react-*` packages (documented norm, predictable tree-shaking) |
| Components (first cut) | Button, DropdownMenu, ContextMenu, Dialog, Tooltip                                  |
| Migration scope        | Build all five + migrate ONE proof (Composer model & effort popovers)               |
| Location               | In-app folder `src/renderer/src/ui` with `@ui` alias and barrel export              |

## Architecture

### Tooling / foundation

- Add Tailwind v4 through `@tailwindcss/vite`, registered in the `renderer.plugins` array of
  `electron.vite.config.ts` (after `react()`).
- New file `src/renderer/src/theme/tailwind.css`:
  - `@import "tailwindcss";`
  - An `@theme` block bridging the existing tokens to Tailwind color/font names, e.g.
    `--color-paper`, `--color-ink`, `--color-ink-soft`, `--color-line`, `--color-card`,
    `--color-accent`, `--color-accent-soft`, plus shadcn-style semantic aliases
    (`--color-background` → paper, `--color-foreground` → ink, `--color-border` → line,
    `--color-primary` → accent, `--color-muted-foreground` → ink-soft) and fonts
    (`--font-ui`, `--font-read`, `--font-mono`).
  - The values reference the same hex codes already in `global.css`'s `:root`, keeping a
    single visual source of truth. `global.css` keeps its `:root` token block unchanged.
- Import `tailwind.css` in `main.tsx` alongside `global.css`.
- Deps (runtime): `@radix-ui/react-dropdown-menu`, `@radix-ui/react-context-menu`,
  `@radix-ui/react-dialog`, `@radix-ui/react-tooltip`, `class-variance-authority`, `clsx`,
  `tailwind-merge`. Dev: `tailwindcss`, `@tailwindcss/vite`.
- `src/renderer/src/ui/lib/cn.ts` exports `cn(...inputs)` = `twMerge(clsx(inputs))`.
- Register a new `@ui` alias → `src/renderer/src/ui` in `electron.vite.config.ts`,
  `vitest.config.ts`, and the `paths` map of `tsconfig.web.json`.

### Library structure

```
src/renderer/src/ui/
  lib/cn.ts
  Button.tsx          cva variants: variant = primary | ghost | danger ; size = sm | md
  DropdownMenu.tsx    styled Radix DropdownMenu parts
  ContextMenu.tsx     styled Radix ContextMenu parts
  Dialog.tsx          styled Radix Dialog (overlay + content + title/description + close)
  Tooltip.tsx         styled Radix Tooltip (+ Provider re-export)
  index.ts            barrel export of all public components
```

- Each Radix wrapper re-exports the primitive's root plus styled sub-parts. Naming follows
  Radix conventions: e.g. `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`,
  `DropdownMenuItem`, `DropdownMenuSeparator`, `DropdownMenuLabel`.
- `Button` is a standalone cva component (not a Radix primitive); it is the styling
  foundation reused by the other components' triggers where helpful.
- Visual style uses Tailwind utilities referencing the bridged tokens so the components match
  the existing paper/ink palette (e.g. `bg-card border border-line rounded-xl`, accent on
  primary, etc.).

### Component APIs

- **Button** — `<Button variant="primary|ghost|danger" size="sm|md">`. Forwards ref, spreads
  native button props, merges `className` via `cn()`. Default `variant="primary"`, `size="md"`.
- **DropdownMenu** — wraps `@radix-ui/react-dropdown-menu`. `DropdownMenuContent` styled with
  the popover look from current `.popover` (white card, border-line, rounded-xl, shadow);
  `DropdownMenuItem` styled like current `.popover > button` (hover `bg-#F1EEE8` equivalent,
  rounded). Supports a `checked`/`on` visual for selected items via an `data-` or prop hook.
- **ContextMenu** — wraps `@radix-ui/react-context-menu`; same content/item styling as
  DropdownMenu, opened by right-click on its `ContextMenuTrigger`.
- **Dialog** — wraps `@radix-ui/react-dialog`; `DialogOverlay` (dimmed backdrop),
  `DialogContent` (centered card), plus `DialogTitle`, `DialogDescription`, `DialogClose`.
- **Tooltip** — wraps `@radix-ui/react-tooltip`; exports `TooltipProvider`, `Tooltip`,
  `TooltipTrigger`, `TooltipContent`. Content styled as a small dark/ink chip.

### Migration proof — Composer model & effort popovers

- In `Composer.tsx`, replace the hand-rolled model and effort controls (the two `.ctl-wrap`
  blocks with `popover === 'model'` / `popover === 'effort'` state) with `<DropdownMenu>` +
  `<Button variant="ghost" size="sm">` triggers and `<DropdownMenuItem>` per option.
- Remove the now-unused `popover` state branches for `'model'` and `'effort'`, and the
  outside-click effect insofar as it only served those two (the context popover remains, so
  keep what it still needs). The `Popover` type narrows to what remains (`null | 'context'`).
- The selected item keeps an "on/active" affordance (accent text), matching today's `.on`.
- `Composer.test.tsx` must still pass; update queries to account for Radix's portal rendering
  and roles (`role="menu"`, `role="menuitem"`) where needed.
- The context-dirs popover and VaultTree menus are explicitly OUT of scope (follow-up plan).

## Testing strategy

- TDD per component with `@testing-library/react` + Vitest (jsdom). Assert behavior, not
  visual styling:
  - Button: renders children, applies variant class, fires `onClick`, forwards `disabled`.
  - DropdownMenu/ContextMenu: trigger opens content, item click fires callback and closes.
  - Dialog: opens on trigger, renders title, closes via close button.
  - Tooltip: content appears on hover/focus (kept light to avoid jsdom timing flakiness).
- Radix relies on pointer/layout APIs jsdom lacks. Add minimal stubs to `vitest.setup.ts`
  only as needed: `Element.prototype.hasPointerCapture`, `Element.prototype.scrollIntoView`,
  and (if required) `ResizeObserver`. Add a stub the first time a test exposes its absence;
  do not pre-add speculatively.
- Use `@testing-library/user-event` for realistic open/close interactions (already compatible;
  add as dev dep if not present).

## Out of scope (future plans)

- Migrating Composer's context-dirs popover, VaultTree `.menu`/`.ctxmenu`, and TaskList
  checkboxes.
- Extracting the library into a separate workspace package.
- A Storybook/stories harness (tests serve as the usage examples for now).
- Moving the token source of truth out of `global.css` into Tailwind.

## Risks / notes

- **Vitest + CSS:** Components import no per-component CSS (Tailwind = classname strings), so
  tests need no CSS compilation. `tailwind.css`/`global.css` are imported only in `main.tsx`,
  not in components, so Vitest never processes them.
- **Portals:** Radix renders menus/dialogs into `document.body` via portal; tests query with
  `screen`, not the component's container.
- **electron-vite plugin order:** `@tailwindcss/vite` goes in `renderer.plugins`; it must not
  be added to `main`/`preload` builds.
