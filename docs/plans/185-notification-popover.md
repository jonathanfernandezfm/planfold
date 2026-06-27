# 185 — Notification popover replacing the announcement banner

**Planned at:** `7980b54` (main HEAD at plan write time)
**Priority:** P2 | **Effort:** M

---

## Problem

The top-of-workspace announcement banner (`AnnouncementBanner.tsx`) occupies a persistent strip of vertical space even when no announcement is active, and when one IS active it displaces the workspace content in a jarring way. Moving the notification surface to a bell button in the nav-rail bottom bar keeps it accessible without polluting the main content area.

---

## Current state (drift check before executing)

| File | Relevant excerpt |
|------|-----------------|
| `src/renderer/src/App.tsx:841` | `{announcement && <AnnouncementBanner announcement={announcement} />}` — banner render inside `<main>` |
| `src/renderer/src/App.tsx:48` | `import { AnnouncementBanner } from './config/AnnouncementBanner'` |
| `src/renderer/src/App.tsx:814` | Help `DropdownMenu` closing tag — the bell button goes immediately after this |
| `src/renderer/src/App.tsx:815–829` | Account avatar `Button` — bell sits between Help and Account |
| `src/renderer/src/config/AnnouncementBanner.tsx` | Full banner component with localStorage dismiss logic |
| `src/renderer/src/config/AnnouncementBanner.test.tsx` | Banner-specific tests (to be deleted) |
| `src/renderer/src/ui/Popover.tsx` | Existing `Popover`/`PopoverTrigger`/`PopoverContent`/`PopoverClose` wrappers (already exported from `@ui`) |
| `src/renderer/src/ui/index.ts:8` | `export * from './Popover'` — already exported |

Run `git diff 7980b54..HEAD -- src/renderer/src/App.tsx src/renderer/src/config/AnnouncementBanner.tsx` to check for drift before trusting the line numbers above.

---

## Ordered steps

### Step 1 — Create `NotificationsButton.tsx`

Create `src/renderer/src/config/NotificationsButton.tsx`:

- Props: `announcement: RemoteAnnouncement | null`
- Local state: `read` — initialized from `localStorage.getItem('planfold.dismissed-announcement.<id>')` (same key as old banner)
- Render a `Button` (ghost, icon, `h-[30px] w-[30px] rounded-lg text-ink-soft hover:bg-hover hover:text-ink`) with a `Bell` icon from `iconoir-react`
- Overlay an absolutely-positioned dot (`h-1.5 w-1.5 rounded-full bg-accent ring-1 ring-paper`) at top-right of the button ONLY when `announcement != null && !read`
- Wrap the button in `Popover` / `PopoverTrigger asChild` / `PopoverContent` (from `@ui`, `side="top"`, `align="start"`, `sideOffset={8}`)
- Popover content when announcement present: icon (WarningTriangle/text-doing for warn, InfoCircle/text-accent otherwise) + title (font-semibold) + body (text-ink-soft) + "Mark as read" button that calls `markRead()` → sets localStorage + `setRead(true)`
- Popover content when no announcement: muted "No notifications" text
- Extract `isDismissed`/`markDismissed` helpers using the same `planfold.dismissed-announcement.<id>` key prefix as the old banner

### Step 2 — Remove old banner

- Delete `src/renderer/src/config/AnnouncementBanner.tsx`
- Delete `src/renderer/src/config/AnnouncementBanner.test.tsx`

### Step 3 — Patch `App.tsx`

- Remove `import { AnnouncementBanner } from './config/AnnouncementBanner'`
- Add `import { NotificationsButton } from './config/NotificationsButton'`
- Add `import { Bell } from 'iconoir-react'` (if not already imported — check existing icon imports)
- Remove the render line `{announcement && <AnnouncementBanner announcement={announcement} />}` from `<main>`
- Insert `<NotificationsButton announcement={announcement} />` immediately after the Help `DropdownMenu` closing tag and before the Account avatar `Button` (around line 815)

### Step 4 — Write tests

Create `src/renderer/src/config/NotificationsButton.test.tsx` (jsdom, `@testing-library/react`, `userEvent`):

- (a) Bell renders with dot when given an unread announcement
- (b) No dot when announcement is null
- (c) Clicking bell button opens the popover showing the announcement title
- (d) Marking as read removes the dot and persists to localStorage
- Clear localStorage in `beforeEach`

### Step 5 — Fix any collateral test failures

Check `App.test.tsx` (if it references `AnnouncementBanner`) and remove those references.

---

## Files in scope

- `src/renderer/src/config/NotificationsButton.tsx` — NEW
- `src/renderer/src/config/NotificationsButton.test.tsx` — NEW
- `src/renderer/src/config/AnnouncementBanner.tsx` — DELETE
- `src/renderer/src/config/AnnouncementBanner.test.tsx` — DELETE
- `src/renderer/src/App.tsx` — MODIFY (remove banner, add bell)

## Files out of scope

- `src/renderer/src/config/useRemoteConfig.ts` — no change needed
- `src/renderer/src/config/useRemoteConfig.test.tsx` — references AnnouncementBanner; remove only if they fail
- `src/renderer/src/ui/Popover.tsx` — no change; already exported
- `src/shared/ipc.ts` — no change
- `src/main/` — no change

---

## Verification commands

```bash
pnpm typecheck   # must pass with zero errors
pnpm test        # all tests must pass
```

---

## Test plan

| Test | Assertion |
|------|-----------|
| Bell with dot | `announcement != null` + no localStorage key → dot element present |
| Bell no dot (null) | `announcement == null` → no dot element |
| Bell no dot (read) | `announcement != null` + localStorage key set to `'1'` → no dot element |
| Popover content | Click bell → popover appears with `announcement.title` text |
| Mark as read | Click "Mark as read" → dot removed, `localStorage` key set to `'1'` |

---

## Maintenance note

- The localStorage key format (`planfold.dismissed-announcement.<id>`) is shared with the old `AnnouncementBanner` so existing dismissed state migrates automatically.
- `useRemoteConfig.test.tsx` tests `AnnouncementBanner` directly — those tests become stale; remove the `AnnouncementBanner` import and its describe-block from that file, or keep it separate. (The `useRemoteConfig` describe block is independent.)
- If the `announcement` shape in `RemoteAnnouncement` ever gains a `url` field, add a link to the popover body and update this plan's maintenance note.
