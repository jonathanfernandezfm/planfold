# Plan 118 — Quick-open palette: input restyle + keyboard-nav hover-hijack fix

**Planned at:** `4d6edbc` · **Priority:** P2 · **Effort:** S · **Risk:** LOW · **Depends on:** 114

## Why

Plan 114 shipped the quick-open palette (Cmd/Ctrl-K). Two follow-up issues were
found:

1. **Input styling mismatch** — the search input uses `bg-transparent` with no
   border or focus ring, which looks unlike every other text input in the app
   (Settings inputs, command-chip input). The palette input should share the same
   `rounded-[9px] border border-line bg-code … focus-visible:ring-2 focus-visible:ring-accent`
   style so it no longer looks foreign inside the dialog.

2. **Keyboard-nav hover hijack** — holding ArrowDown to scroll the results list
   does not reliably land on the last/first item. Root cause: each list item had
   `onMouseEnter={() => setHighlightedIdx(idx)}`. When ArrowDown scrolls the list
   under a stationary mouse cursor, the cursor ends up hovering a different (middle)
   item, which fires `onMouseEnter` and overwrites the keyboard highlight. The
   modulo wrap in the ArrowDown handler (`(idx + 1) % results.length`) is correct;
   it is the mouseEnter that overrides it.

## Root cause (confirmed)

`QuickOpen.tsx` line ~110:

```tsx
onMouseEnter={() => setHighlightedIdx(idx)}
```

When the list scrolls under a stationary cursor, multiple `mouseenter` events fire
for different items as each one passes under the pointer — none of them represent a
real pointer movement, but all of them call `setHighlightedIdx`.

## Fix

### 1. Keyboard-nav hover hijack

Track the last pointer `clientX`/`clientY` in a ref. Replace `onMouseEnter` with
`onMouseMove` and only call `setHighlightedIdx` when the coordinates have actually
changed since the last recorded position:

```tsx
const lastPointerPos = useRef<{ x: number; y: number } | null>(null)

const handleItemMouseMove = (e: React.MouseEvent, idx: number): void => {
  const prev = lastPointerPos.current
  if (prev && prev.x === e.clientX && prev.y === e.clientY) return
  lastPointerPos.current = { x: e.clientX, y: e.clientY }
  setHighlightedIdx(idx)
}
```

Also reset `lastPointerPos.current = null` when the dialog opens (alongside the
existing `query` / `highlightedIdx` resets), so reopening the palette doesn't
inherit stale coordinates.

### 2. Input restyle

Replace the header `<div>` + `bg-transparent` input with a padded wrapper and an
input styled to match the app's canonical text inputs:

```tsx
<div className="px-3 py-2.5">
  <input
    …
    className="w-full rounded-[9px] border border-line bg-code px-[11px] py-2 font-ui text-[13.5px] text-ink placeholder:text-ink-soft outline-none focus-visible:ring-2 focus-visible:ring-accent"
  />
</div>
<div className="border-t border-line max-h-[340px] overflow-y-auto [scrollbar-gutter:stable]">
```

The bottom border that separated input from results is now `border-t` on the
results container, so the input wrapper can be a simple padded div. `max-h` is
reduced slightly (360px → 340px) to account for the extra padding the bordered
input adds.

## Files changed

- `src/renderer/src/components/QuickOpen.tsx` — nav fix + input restyle
- `src/renderer/src/components/QuickOpen.test.tsx` — two new tests

## Tests added

- **ArrowDown wrap** — press ArrowDown `entries.length` times on 4 entries;
  highlight wraps back to index 0 and Enter selects the first item.
- **Same-coordinate mousemove does not override keyboard highlight** — fire
  `mouseMove` at `{clientX:100, clientY:200}` on item 1 (real move → updates
  highlight), then fire another `mouseMove` at the same coordinates on item 0
  (scroll-induced, no real move → highlight stays on item 1).

## Verification

All three pass:

```
pnpm typecheck   ✓
pnpm test        ✓
pnpm build       ✓
```

## Done criteria

- Input in the palette matches the `rounded-[9px] border border-line bg-code …
  focus-visible:ring-2 focus-visible:ring-accent` style used in Settings.
- Holding ArrowDown to the last item and pressing once more wraps to the first
  item without the highlight being hijacked by a hover event.
- All existing + new tests pass; typecheck and build are clean.

## Maintenance notes

- If the `@ui` library gains a reusable `Input` primitive later, the palette
  input is a candidate for migration.
- The stationary-pointer guard compares integer pixel coordinates; sub-pixel
  pointer positions (rare) would still trigger an update, which is acceptable.
