# Plan 144 — Dark-mode popover input, z-index, and text-styling toolbar

**Planned at:** `3eb62b3`
**Priority:** P2 | **Effort:** S | **Status:** DONE

---

## Goal

Fix three dark-mode / positioning bugs in the popover and inline-toolbar layer so
the app renders correctly at all times in both light and dark themes.

---

## The three bugs

### Bug 1 — AI popover input is white in dark mode

`src/renderer/src/components/AskAiPopover.tsx` line 39 had a hardcoded
`bg-white` on the `<Textarea>` className. Because the token layer drives dark
mode entirely through CSS variables (never `dark:` variants), `bg-white` is
always `#ffffff` and completely ignores the dark theme override. The fix replaces
it with `bg-card text-ink placeholder:text-ink-soft` — all CSS-variable-backed
tokens — so the textarea surface and text follow the theme automatically.

**Files:** `src/renderer/src/components/AskAiPopover.tsx`

### Bug 2 — AI popover opens behind the native window controls

The app runs frameless with the OS Window-Controls-Overlay drawn over the
top-right corner (see `global.css` lines 186–195, `env(titlebar-area-*)`). The
shared `PopoverContent` used `z-30`, which places it below app chrome layers,
and had no `collisionPadding` to keep Radix's built-in `avoidCollisions` from
letting the popover drift into the OS-controlled top-right region.

The fix in `src/renderer/src/ui/Popover.tsx`:
- Raises `z-30` → `z-50` so the popover sits above all app-level chrome.
- Adds a default `collisionPadding` of `{ top: 48, right: 16, bottom: 8, left: 8 }`
  — 48 px of top clearance (generous over the 40 px titlebar) — so Radix's
  collision avoidance nudges the popover down/left before it would slide under
  the OS overlay.
- Exposes `avoidCollisions` (default `true`) and `collisionPadding` as
  overridable props so callers can still tune per-use.

**Files:** `src/renderer/src/ui/Popover.tsx`

### Bug 3 — Text-styling popover (BubbleMenu) wrong in dark mode

Tiptap's `BubbleMenu` wraps content in a tippy.js tooltip whose **default
theme** injects a white/light background and an arrow around the child content.
In dark mode this light wrapper bleeds around the `ProseToolbar`'s `bg-card`
surface, creating a mismatched halo.

The fix passes `tippyOptions={{ theme: 'none', arrow: false }}` to `BubbleMenu`
in `src/renderer/src/components/blocks/ProseEditable.tsx`. With `theme: 'none'`
tippy applies no theme class, so its structural wrapper has no background or
border of its own; the `ProseToolbar`'s own `bg-card border-line shadow-composer`
fully controls the visible surface. With `arrow: false` the tippy arrow (which
would also be theme-coloured) is removed entirely.

The `ProseToolbar` itself already uses correct tokens throughout (`bg-card`,
`border-line`, `shadow-composer`, `text-ink-soft`, `hover:bg-hover`,
`bg-accent-soft`, `text-accent`) — no changes were needed there.

**Files:** `src/renderer/src/components/blocks/ProseEditable.tsx`

---

## Files in scope

| File | Change |
|------|--------|
| `src/renderer/src/components/AskAiPopover.tsx` | Replace `bg-white` with `bg-card text-ink placeholder:text-ink-soft` |
| `src/renderer/src/ui/Popover.tsx` | z-30 → z-50, add default `collisionPadding`, expose `avoidCollisions` prop |
| `src/renderer/src/components/blocks/ProseEditable.tsx` | Pass `tippyOptions={{ theme: 'none', arrow: false }}` to `BubbleMenu` |
| `src/renderer/src/components/AskAiPopover.test.tsx` | Add regression test: textarea must not have `bg-white`, must have `bg-card`/`text-ink`/`placeholder:text-ink-soft` |
| `src/renderer/src/ui/Popover.test.tsx` | Add test: `PopoverContent` carries `z-50` |

---

## Verification

```
pnpm typecheck   # must pass with 0 errors
pnpm test        # new tests must pass; all existing tests unchanged
pnpm build       # electron-vite build must succeed
```

---

## Done criteria

- `AskAiPopover` textarea has no `bg-white`; it uses `bg-card`, `text-ink`,
  `placeholder:text-ink-soft`.
- `PopoverContent` uses `z-50` and ships a default `collisionPadding` of
  `{ top: 48, right: 16, … }`.
- `BubbleMenu` in `ProseEditable` is passed `tippyOptions={{ theme: 'none', arrow: false }}`.
- `pnpm typecheck`, `pnpm test`, and `pnpm build` all pass.
- No `dark:` variants introduced; no hardcoded light/dark colors added.
