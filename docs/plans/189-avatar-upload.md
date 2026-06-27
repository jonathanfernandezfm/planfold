# Plan 189 — Upload a custom avatar image

**Planned at:** `7980b54` (HEAD at plan-write time)
**Priority:** P3 | **Effort:** M | **Depends on:** —

---

## Problem

The Avatar component only displays initials derived from the user's name, or a
`User` icon when no name is set. There is no way to attach a real photo to the
profile. Users with a photo identity feel the experience is impersonal.

---

## Current state (drift check these before starting)

| File | What to check |
| ---- | ------------- |
| `src/renderer/src/components/Avatar.tsx:4-8` | `AvatarProps` — `{ name?, color, sizeClass? }`, no `image` prop |
| `src/renderer/src/settings/useSettings.ts:7-11` | `Profile` — `{ name, email, color }`, no `avatar` field |
| `src/renderer/src/settings/useSettings.ts:62` | `DEFAULT_SETTINGS.profile` — `{ name: '', email: '', color: PROFILE_COLORS[0] }` |
| `src/renderer/src/settings/useSettings.ts:112-116` | `mergeSettings` profile block — does not carry `avatar` |
| `src/renderer/src/App.tsx:824-828` | nav-rail `<Avatar>` call — no `image` prop |
| `src/renderer/src/components/settings/SettingsView.tsx:1306-1313` | Account avatar row — no upload button |
| `src/shared/ipc.ts:93-131` | `IPC` map — no `pickAvatar` channel |
| `src/shared/ipc.ts:53-91` | `PlanfoldApi` — no `pickAvatar` method |
| `src/preload/index.ts:6-48` | preload bridge — no `pickAvatar` binding |
| `src/main/index.ts:96-105` | `pickVault` pattern to follow for `dialog.showOpenDialog` |

---

## Ordered steps

### 1. `useSettings.ts` — extend `Profile` with optional `avatar`

- Add `avatar?: string` to the `Profile` interface.
- `DEFAULT_SETTINGS.profile` stays as-is (no avatar = undefined).
- In `mergeSettings`, add `...(stored.profile?.avatar != null ? { avatar: stored.profile.avatar } : {})` to the profile spread so existing stored settings without the field upgrade cleanly.

### 2. `src/shared/ipc.ts` — add `pickAvatar` channel

- Add `pickAvatar: 'profile:pickAvatar'` to the `IPC` const.
- Add `pickAvatar(): Promise<string | null>` to `PlanfoldApi`.

### 3. `src/preload/index.ts` — bind `pickAvatar`

- Add `pickAvatar: () => ipcRenderer.invoke(IPC.pickAvatar)` to the `api` object.

### 4. `src/main/avatar.ts` — pure validator

Create a new module exporting:

```ts
export interface AvatarInput { size: number; ext: string }
export type AvatarValidation = { ok: true } | { ok: false; reason: string }
export function validateAvatar(input: AvatarInput): AvatarValidation
```

- Allowed extensions: `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp` (lowercase comparison).
- Max size: 1 MB (1 048 576 bytes).
- Returns `{ ok: false, reason: '...' }` for oversize or disallowed extension.

### 5. `src/main/index.ts` — register `pickAvatar` IPC handler

Import `validateAvatar` from `./avatar`. Add the handler after the existing `pickDirectory` handler:

```ts
ipcMain.handle(IPC.pickAvatar, async () => {
  if (!mainWindow) return null
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }]
  })
  if (result.canceled || result.filePaths.length === 0) return null
  const filePath = result.filePaths[0]
  const ext = filePath.slice(filePath.lastIndexOf('.')).toLowerCase()
  const stat = await fs.stat(filePath)
  const validation = validateAvatar({ size: stat.size, ext })
  if (!validation.ok) return null
  const data = await fs.readFile(filePath)
  const mime = ext === '.png' ? 'image/png'
    : ext === '.gif' ? 'image/gif'
    : ext === '.webp' ? 'image/webp'
    : 'image/jpeg'
  return `data:${mime};base64,${data.toString('base64')}`
})
```

### 6. `src/renderer/src/components/Avatar.tsx` — add `image` prop

- Add `image?: string` to `AvatarProps`.
- When `image` is truthy, render an `<img>` filling the outer span; otherwise fall back to the current initials/icon behavior.
- The outer span's `backgroundColor` style should not apply when an image is shown (or it can remain — image covers it).

### 7. `src/renderer/src/App.tsx` — pass `image` to nav Avatar

Add `image={settings.profile.avatar}` to the `<Avatar>` call at the nav-rail Account button (~line 824).

### 8. `src/renderer/src/components/settings/SettingsView.tsx` — account section

In `AccountSection`:
- The existing Avatar preview row (~line 1306) now passes `image={profile.avatar}` to `<Avatar>`.
- Update the subtitle: "Upload a photo or pick a color below."
- Add two buttons next to the avatar: "Upload photo" (calls `pickAvatar()`, stores result) and "Remove" (only shown when `profile.avatar` is set, clears it).

---

## Out of scope

- Cropping, resizing, or compression of the uploaded image.
- Syncing avatar to backend service (future plan).
- Avatar display in plan documents or comments.
- Remote URL avatars.

---

## Verification

```
pnpm typecheck   # must exit 0
pnpm test        # must exit 0; new tests cover validateAvatar + Avatar image prop
```

---

## Test plan

- `src/main/avatar.test.ts` (node env): `validateAvatar` — accepts `.png` < 1 MB; rejects oversize; rejects disallowed ext `.bmp`.
- `src/renderer/src/components/Avatar.test.tsx`: renders `<img>` when `image` prop supplied; falls back to initials when `image` is absent.
- `src/shared/ipc.test.ts`: add `pickAvatar` to `EXPECTED_API_METHODS` and `IPC.pickAvatar` to the channel key assertions.

---

## Maintenance note

Avatar data URLs can be large (a 1 MB file becomes ~1.37 MB base64). They are
stored in `localStorage` alongside the rest of `planfold.settings`. If the
setting store later migrates to electron-store or a database, avatar should move
to a separate key or a file on disk to avoid quota pressure.
