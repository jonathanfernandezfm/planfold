# Plan 183 — Announcement Banner Iconography

**Planned against commit `4a30d3b`**

## Problem

`src/renderer/src/config/AnnouncementBanner.tsx` was added (as part of plan 162 —
server-controlled remote config + announcement banner) with raw Unicode glyphs:
`⚠` (warn level icon), `ℹ` (info level icon), and `✕` (dismiss button). This
directly regresses the iconography convention established by plan 068, which
replaced all scattered Unicode glyphs with `iconoir-react` icons across the app.

The dismiss button also lacked the app's standard focus-visible treatment (`rounded
outline-none focus-visible:ring-2 focus-visible:ring-accent`), which plan 064
established for accessibility compliance.

## Fix

### 1. Icon imports

Add `import { WarningTriangle, InfoCircle, Xmark } from 'iconoir-react'` at the
top of `AnnouncementBanner.tsx`. These three exports are verified valid in the
installed `iconoir-react` package.

### 2. Leading icon span

Replace the glyph with an iconoir component, keeping the same color logic:

```jsx
const Icon = isWarn ? WarningTriangle : InfoCircle
// ...
<span className={cn('mt-px shrink-0', isWarn ? 'text-doing' : 'text-accent')} aria-hidden>
  <Icon className="h-4 w-4" />
</span>
```

- `aria-hidden` is correct: the banner's `role="status"` + `aria-live="polite"`
  wrapper already provides the accessible announcement; the icon is decorative.
- `font-semibold` removed from the span (only needed for the glyph character weight).

### 3. Dismiss button

Replace `✕` with `<Xmark className="h-4 w-4" aria-hidden />` and add the
standard icon-button focus and layout classes:

```jsx
className="ml-auto flex shrink-0 cursor-pointer items-center border-none
           bg-transparent p-0.5 text-ink-soft transition-colors hover:text-ink
           rounded outline-none focus-visible:ring-2 focus-visible:ring-accent"
```

The existing `aria-label="Dismiss announcement"` names the button; `aria-hidden`
on the `Xmark` prevents duplicate announcement.

## New test

`src/renderer/src/config/AnnouncementBanner.test.tsx` — jsdom, testing-library +
userEvent. Four cases:

1. Renders title + body for an `info` announcement; dismiss button is present.
2. Renders without crashing for a `warn` announcement.
3. Clicking dismiss hides the banner (component returns null).
4. Asserts raw glyphs (`✕`, `⚠`, `ℹ`) are not in the document.

`localStorage.clear()` in `beforeEach`; fresh `id` via `crypto.randomUUID()` per
test to avoid dismissal state bleed.

## Files changed

- `src/renderer/src/config/AnnouncementBanner.tsx` — icon import + icon components
- `src/renderer/src/config/AnnouncementBanner.test.tsx` — new test file
- `docs/plans/183-announcement-banner-icons.md` — this plan doc
- `docs/plans/README.md` — index row added

## Verification

```
pnpm typecheck   # passes (no type errors)
pnpm test -- src/renderer/src/config/AnnouncementBanner.test.tsx
# 4 passed ✓
```

## Maintenance note

Any new UI element that needs an icon MUST use `iconoir-react` — not Unicode
glyphs, not emoji, not raw SVG copy-pasted inline. The convention is:

```
import { SomeIcon } from 'iconoir-react'
<SomeIcon className="h-4 w-4" />
```

Use `h-4 w-4` for standard inline icons (matches `Dialog` close, this banner).
Use `aria-hidden` on decorative icons; rely on nearby `aria-label` / `role` for
accessible naming. See plan 068 for the full cleanup history.
