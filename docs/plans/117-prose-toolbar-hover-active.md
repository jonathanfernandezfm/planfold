# Plan 117 — Hover + pressed/click states on the prose floating toolbar

**Priority**: P3 | **Effort**: S | **Depends on**: 115

## Problem

The prose selection toolbar (Tiptap BubbleMenu, shipped in plan 115) has weak
interactive feedback. Buttons only have a subtle `hover:bg-hover` and a toggled-on
`isActive` style (`bg-accent-soft text-accent`). There is no distinct pressed /
click (CSS `:active`) visual response, and the hover state does not change the text
color, leaving the button feeling flat when moused over.

## Solution

Refine the button `className` in `ProseToolbar.tsx` so three clearly distinct
states are visible:

| State | Classes |
|---|---|
| Default | `text-ink-soft` |
| Hover (inactive) | `hover:bg-hover hover:text-ink` |
| Pressed / click (CSS `:active`) | `active:bg-accent-soft active:text-accent active:scale-95` |
| Toggled-on (`isActive`) | `bg-accent-soft text-accent` (unchanged) |

The tactile `active:scale-95` gives immediate mousedown feedback before the
toggle-state settles. Switching `transition-colors` to `transition` ensures the
transform is also covered by the transition.

No new tokens are introduced; all classes use existing theme utilities.

## Files changed

- `src/renderer/src/components/blocks/ProseToolbar.tsx` — button `className` update
- `src/renderer/src/components/blocks/ProseToolbar.test.tsx` — new assertions for
  `hover:bg-hover`, `hover:text-ink`, `active:bg-accent-soft`, `active:text-accent`,
  `active:scale-95`, and `transition`

## Constraints honored

- Tailwind utilities only in JSX; no new `global.css` selectors.
- No `dark:` variants.
- Existing tokens only.
- `border-none` preserved on buttons (intentional from prior commit).

## Verification

`pnpm typecheck`, `pnpm test`, `pnpm build` all pass.
