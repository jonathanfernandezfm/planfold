# Plan 122 — Uniform 700px width for Settings sections (incl. analytics/statistics)

**Status:** DONE — this PR  
**Priority:** P3  
**Effort:** S  
**Depends on:** 110 (Statistics section, DONE)  
**Planned at:** 4d6edbc

---

## Problem

The Settings content wrapper in `SettingsView.tsx` (line 190) used only
`max-w-[700px]`, which caps width but does not guarantee it. On a window
narrower than 700 px the content can render at whatever width the flex layout
provides, and all sections — General, Statistics, Providers, etc. — share the
same narrower column rather than a consistent 700 px.

### What the widths actually were before this change

Every section, including Statistics, was rendered inside a single shared
`<div className="max-w-[700px] px-14 pt-12 pb-[120px]">` child of the
`items-center` flex `<main>`. `max-w` alone means:

- Window ≥ 700 px wide (after nav rail): wrapper is exactly 700 px. Effectively
  consistent in practice on a typical desktop.
- Window < 700 px wide: wrapper shrinks to fill available width. No section was
  wider than any other (they all shared the same div), but none was reliably 700 px.

The Statistics section's `flex gap-4` card row with `flex-1` cards already filled
the full available width of that wrapper. There was no per-section width difference;
the problem was purely that the single shared wrapper could be less than 700 px.

---

## What changed

Added `w-[700px]` to the shared content wrapper div so it always renders at
exactly 700 px (up to the `max-w-[700px]` cap):

```tsx
// Before
<div className="max-w-[700px] px-14 pt-12 pb-[120px]">

// After
<div className="w-[700px] max-w-[700px] px-14 pt-12 pb-[120px]">
```

This is a one-class change to one element. Because every Settings section
renders inside this single wrapper, all sections are identically and explicitly
700 px wide. No per-section style was touched. The Statistics cards already
stretched to fill the wrapper via `flex-1`; they continue to do so.

`max-w-[700px]` is kept so the content still respects a window narrower than
700 px (i.e. does not overflow horizontally — it will clip to available space
as before in that degenerate case, which is acceptable for a desktop app).

---

## Files changed

| File | Change |
|---|---|
| `src/renderer/src/components/settings/SettingsView.tsx` | Added `w-[700px]` to the shared content wrapper (line 190) |
| `src/renderer/src/components/settings/SettingsView.test.tsx` | Added assertion that the content wrapper carries both `w-[700px]` and `max-w-[700px]` |

---

## Verification

- `pnpm typecheck` — pass  
- `pnpm test` — pass  
- `pnpm build` — pass
