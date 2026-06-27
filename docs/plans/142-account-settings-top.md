# Plan 142 — Move Account section to top of Settings nav

**Planned at:** `3eb62b3`

## Goal

Make the Account section the first (top-most) nav item in the Settings sidebar, so users can access their profile immediately without scrolling past other sections.

## Files in scope

- `src/renderer/src/components/settings/SettingsView.tsx` — the only change: reorder the `NAV` array.

## Current state

The `NAV` array (lines 57–126) declares three groups:

- **General** — `general`
- **Preferences** — `appearance`, `providers`, `models`, `context`, `repositories`, `statistics`
- **Advanced** — `developer`, `integrations` (stub), `account`, `experimentals` (stub)

`account` sits third in the Advanced group — near the bottom of the nav.

## Steps

1. Move the `account` NavItem to the top of the General group (before `general`), so General now contains `account` then `general`.
2. Remove `account` from the Advanced group. The remaining Advanced items are `developer`, `integrations`, `experimentals`.
3. Keep the `isStub` helper, the `case 'account'` render, and `AccountSection` component entirely unchanged.
4. Keep `initialSection` defaulting to `'general'` — no behaviour change needed.

## Verification

```
pnpm typecheck   # must pass with 0 errors
pnpm test        # must pass (no test asserts nav order)
pnpm build       # must produce a clean electron-vite build
```

## Done criteria

- Account nav button renders as the first `<button>` inside the Settings nav.
- Clicking it shows the real AccountSection (name/email/color fields), not "Coming soon".
- All other sections render correctly and their order is unchanged relative to each other.
- `pnpm typecheck`, `pnpm test`, and `pnpm build` all pass.
