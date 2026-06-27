# Plan 134 — Local profile / Account settings section

**Planned at:** commit `4d6edbc`, 2026-06-27 · **Priority:** P3 · **Effort:** M · **Risk:** LOW · **Depends on:** —

## Why

The **Account** section in Settings is a "Coming soon" stub. There is no notion
of a user in Planfold today. This plan replaces the stub with a real
**local profile** (display name, email, avatar color) that lives entirely in the
existing renderer settings store — no auth server, no network. The profile
personalizes the app (an initials avatar in the rail footer) and seeds a future
sync feature. Everything is renderer-only and reuses `useSettings` +
`localStorage['planfold.settings']`; no main-process or IPC changes.

## Stack / conventions (match these)

- Electron 31 + React 18 + TypeScript + Tailwind v4 + Vitest. Package manager is **pnpm**.
- **All styling MUST be Tailwind utilities in JSX.** Do NOT edit `global.css`, do
  NOT add `dark:` variants (dark mode is handled by the token layer). Reuse tokens
  (`text-ink`, `text-ink-soft`, `bg-card`, `bg-subtle`, `border-line`,
  `text-accent`, `bg-accent-soft`). Icons: `iconoir-react`. Primitives: `Button`,
  `SingleSelect` from `@ui`. Match the row layout used by other sections in
  `SettingsView.tsx` (heading `font-read text-[26px]`, rows `border-b border-line py-6`).
- Tests are co-located `*.test.ts(x)`; `.tsx` uses jsdom. Path aliases: `@shared`
  → `src/shared`, `@ui` → `src/renderer/src/ui`.

## Current state

`src/renderer/src/settings/useSettings.ts` defines `Settings`, `DEFAULT_SETTINGS`,
`mergeSettings`, `updateSettings`, and the `useSettings()` hook backed by
`useSyncExternalStore` + `localStorage['planfold.settings']`. `mergeSettings`
upgrades old payloads defensively (e.g. an old payload with no `providers` gets
the default transports).

`src/renderer/src/components/settings/SettingsView.tsx` defines a `SectionId`
union, a `NAV` array of groups, an `isStub()` helper, and a `STUB_COPY` record.
The **Account** nav item currently has `stub: true`, so it renders via
`StubSection` with "Coming soon" copy. The other sections (General/Appearance/
Providers/Models/Context/Statistics/Developer) show the real-content pattern to
follow.

## Data model

- `useSettings.ts`: add `profile: { name: string; email: string; color: string }`
  to `Settings` (`color` is one of a few preset avatar colors).
- `DEFAULT_SETTINGS.profile = { name: '', email: '', color: <first preset> }`.
- `mergeSettings`: `profile: { name: stored.profile?.name ?? '', email:
  stored.profile?.email ?? '', color: stored.profile?.color ?? DEFAULT }`
  (defensive — old payloads have no profile).
- Export a `PROFILE_COLORS` array of ~5 preset hex strings (theme-friendly: the
  accent + a few neutrals/brand-ish) so the picker and the avatar share it.

## Settings UI (`SettingsView.tsx`)

- Remove `account` from `isStub()` (so it's no longer a stub) and remove the
  `account` entry from `STUB_COPY`. Keep the `account` nav item (icon `User`) but
  drop its `stub: true`.
- Add `AccountSection` (rendered when `section === 'account'`):
  - Heading "Account" + intro copy: "Local profile. Stored on this device and
    used to personalize your plans. Sync is coming later."
  - An **avatar preview**: a rounded circle showing initials derived from
    `profile.name` (first letters of first/last word, uppercased) or a `User`
    iconoir icon when empty, filled with `profile.color` (white initials text).
  - **Name** input + **Email** input (`type=email`) bound to `settings.profile`,
    updating via `update({ profile: { ...settings.profile, name: e.target.value } })`
    (live — the store persists on every update).
  - **Avatar color** row: a small swatch picker (5 preset color buttons; the
    selected one gets a ring `ring-2 ring-accent`). Clicking sets `profile.color`.
  - Match the existing row pattern (label + description on the left, control on
    the right; `border-b border-line py-6`).

## Optional touch (in scope, keep minimal)

In `src/renderer/src/App.tsx`, in the **rail footer** (the row with Settings +
Help buttons), add a small initials avatar button (extract a tiny `Avatar` helper
into `src/renderer/src/components/Avatar.tsx` and reuse it in both places) that
opens Settings (`onClick={() => setView('settings')}`). If the name is empty,
show a `User` icon. Keep it `h-[30px] w-[30px]` to match the other footer
buttons.

## Files in scope

- `src/renderer/src/settings/useSettings.ts` (+test)
- `src/renderer/src/components/Avatar.tsx` (new, +test)
- `src/renderer/src/components/settings/SettingsView.tsx` (+test)
- `src/renderer/src/App.tsx` (footer avatar only — minimal)

## Files explicitly OUT of scope

- Any real authentication / network sync. Passwords. Multi-account. Telemetry.
- `src/main/**`, `src/shared/**`, `src/preload/**` — no IPC/main changes.
- `global.css`, `tailwind.css` — no CSS/token changes.
- Any other Settings section's behavior.

## Steps

### 1. Data model (`useSettings.ts`)

Add the `profile` field + `PROFILE_COLORS`, wire `mergeSettings` defensively, and
seed `DEFAULT_SETTINGS.profile` with the first preset color.

### 2. `Avatar` helper (`components/Avatar.tsx`)

A pure presentational circle: props `{ name?: string; color: string; size? }`.
Derive initials from the first letters of the first/last whitespace-separated
word (uppercased, max 2 chars). When `name` is empty, render a `User` iconoir
icon. Fill the circle with `color` (inline `style={{ backgroundColor: color }}`
— data-driven, allowed) and white initials text. Reused by the Account preview
and the rail footer.

### 3. `AccountSection` in `SettingsView.tsx`

Remove `account` from `isStub()` + `STUB_COPY`, drop its nav `stub: true`, add
the render arm `{section === 'account' && <AccountSection />}`, and implement
the component following the existing row pattern.

### 4. Rail footer avatar in `App.tsx`

Minimal: import `Avatar` + `useSettings`, add one `<Avatar>`-backed button to the
footer row that calls `setView('settings')`. Do not refactor anything else.

## Verification (run from the worktree root with pnpm)

1. `pnpm typecheck` → no errors.
2. `pnpm test` → all green, including the new/extended tests.
3. `pnpm lint` → clean.

## Done criteria (machine-checkable)

- `DEFAULT_SETTINGS.profile` is `{ name: '', email: '', color: PROFILE_COLORS[0] }`.
- An old payload without `profile` merges to that default.
- Settings has a real **Account** section with name/email inputs and a color
  picker bound to the store; `isStub('account')` is `false`.
- `pnpm typecheck`, `pnpm test`, `pnpm lint` all pass.

## Test plan

- `useSettings.test.tsx`: `profile` default + merge of an old payload without
  `profile` + update.
- `SettingsView.test.tsx`: Account section renders inputs bound to settings;
  typing name updates the store; color picker changes `profile.color`;
  `isStub('account')` is false now.
- `Avatar.test.tsx`: renders initials from a name; renders fallback icon when
  empty.

## Maintenance notes

When real sync lands, the `profile` object is the natural serialization unit to
send; add an `id`/`lastSyncedAt` field then. Avatar colors are an open set —
extend `PROFILE_COLORS` rather than free-form hex input to keep them
theme-friendly.

## STOP conditions

- Cited code doesn't match reality (drift since `4d6edbc`).
- A verification command fails twice after a reasonable fix.
- Change requires touching out-of-scope files.
