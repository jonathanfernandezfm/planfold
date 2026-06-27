# Plan 157 — "About" settings section (version, description, links)

**Planned at commit:** `e25bc94`
**Priority:** P3 · **Effort:** S · **Risk:** LOW · **Depends on:** — (008 settings shell, 110/134/142 sections shipped)

## Why this matters

The app version is only visible tucked into the Help dropdown footer. There is no
prominent "About" surface in Settings — a standard expectation. This adds a small
read-only **About** section: app name, version, one-line description, and links
(repo/changelog/docs as available). It is renderer-only and display-only — a
clean home for a future "Check for updates" affordance (the auto-update design
spike, plan 052, is done; this section is where its button will live later).

## Current state (verified at `e25bc94`)

- Settings sections + nav live in
  `src/renderer/src/components/settings/SettingsView.tsx`. Section ids are a
  `SectionId` union and nav groups are declared there (read the file: find the
  `SectionId` type, the nav-group array, the `isStub`/`STUB_COPY` handling, and
  the existing section components like the Statistics/Account sections to copy
  their layout/heading conventions).
- The version source is `src/renderer/src/version.ts` (exports the app version
  from package metadata). It is already imported in `App.tsx` for the Help footer
  (search `version`).
- Section width convention: 700px uniform (plan 122) — match it (look at how
  another section sets its container width and copy it).

## Scope

**In scope:**
- `src/renderer/src/components/settings/SettingsView.tsx` — add an `'about'`
  `SectionId`, a nav item (place it in the most fitting existing group, e.g.
  alongside General/Help-ish items; match existing grouping), and an
  `AboutSection` component.
- A test in the existing SettingsView test file (or a new co-located test)
  asserting the About section renders the version string.

**Out of scope (do NOT touch):**
- Any IPC, main-process code, or actual update-checking logic (the "Check for
  updates" button is **not** part of this plan — do not add a non-functional
  button that implies behavior; you may add a static "You're on vX.Y.Z" line
  only).
- Reordering or restyling other sections.
- `global.css`, new tokens, `dark:` variants.

## Steps

1. Read `SettingsView.tsx` end-to-end to learn the section/nav pattern and copy
   an existing simple section (e.g. the Account or Statistics section) as the
   structural template. Note the 700px width wrapper and heading typography.
2. Add `'about'` to `SectionId`; add the nav entry; render `<AboutSection />`
   when selected.
3. `AboutSection`: show the app name ("Planfold"), `Planfold v{version}` using
   the `version.ts` export, the product one-liner (reuse the description from
   `package.json` / the existing About copy if any — keep it short), and any
   links that already exist in the Help dropdown (reuse those URLs/handlers if
   present; otherwise omit links rather than inventing URLs). All Tailwind-in-JSX
   with existing tokens.
4. Test: render Settings on the About section and assert the version string from
   `version.ts` appears.

## Verification (from the worktree root)

```
pnpm install        # first run only
pnpm typecheck
pnpm test
pnpm build
```

## Done criteria

- Settings has an "About" section showing the app name, version, and description.
- A test asserts the version renders.
- `pnpm typecheck && pnpm test && pnpm build` all green.
- No IPC, no fake update button, no `global.css`/token/`dark:` changes.

## STOP conditions

- If there is no clean version source to read, STOP and report (do not hardcode a
  version literal — `version.ts` is the single source).

## Maintenance note

When auto-update (plan 052 design) is implemented, its "Check for updates"
button and status belong in this section.
