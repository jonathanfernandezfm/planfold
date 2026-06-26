# Plan 111 — Feedback capture (dialog + local persistence backend)

**Planned at:** `4083372` · **Priority:** P2 · **Effort:** M · **Risk:** LOW · **Depends on:** —

## Why

The Help dropdown has an inert **Feedback** item (`src/renderer/src/App.tsx`,
around line 582). This wires it to a real flow: a Radix dialog where the user
picks a category and types a message, persisted by the **main process** to a
local `feedback.json` file in the app's `userData` directory (the "backend").
No network — this is a local, single-user desktop app. It establishes the
feedback channel end-to-end so a future server sink is a one-function swap.

## Stack / conventions (match these)

- Electron 31 main↔renderer over a typed IPC bridge. Package manager **pnpm**.
- IPC is declared in **three** places that must stay in sync:
  1. `src/shared/ipc.ts` — the `PlanfoldApi` interface + the `IPC` channel-name map.
  2. `src/preload/index.ts` — the `api` object that calls `ipcRenderer.invoke`.
  3. `src/main/index.ts` — `ipcMain.handle(IPC.x, …)` in `registerIpc()`.
- Main-process file modules live in `src/main/` (see `config.ts`, `secrets.ts`)
  and have co-located `*.test.ts`.
- **All renderer styling is Tailwind utilities**, existing tokens only; no
  `global.css`, no `dark:`. Use the `@ui` `Dialog` primitives (grep
  `src/renderer/src/ui/Dialog.tsx` and its test for the exact exported names and
  props — there is an existing Radix-based Dialog component).
- Tests co-located; `.tsx` jsdom. Aliases `@shared`, `@ui`.

## Current state

The Help dropdown in `App.tsx` (inside the rail footer `<DropdownMenu>`):

```tsx
<DropdownMenuItem className="flex items-center gap-2">
  <ChatLines width={14} height={14} aria-hidden />
  Feedback
</DropdownMenuItem>
```

`registerIpc()` in `src/main/index.ts` registers handlers and uses
`app.getPath('userData')` for config (`configPath()` returns
`join(app.getPath('userData'), 'planfold.json')`). The secrets module
(`src/main/secrets.ts`) is a good shape reference for a small main module with a
test.

## Files in scope

- `src/main/feedback.ts` — **new** main module: `appendFeedback(dir, entry)` and
  `readFeedback(dir)`, persisting to `join(dir, 'feedback.json')`.
- `src/main/feedback.test.ts` — **new** unit tests using a temp dir.
- `src/shared/ipc.ts` — add `submitFeedback(entry): Promise<void>` to
  `PlanfoldApi` and `submitFeedback: 'feedback:submit'` to `IPC`; export a
  `FeedbackEntry` type.
- `src/preload/index.ts` — add `submitFeedback`.
- `src/main/index.ts` — add the handler (write to `app.getPath('userData')`).
- `src/renderer/src/components/FeedbackDialog.tsx` — **new** dialog component.
- `src/renderer/src/components/FeedbackDialog.test.tsx` — **new** test.
- `src/renderer/src/App.tsx` — wire the Feedback `DropdownMenuItem` to open the dialog.

## Files explicitly OUT of scope

- No network calls, no telemetry, no external services.
- Do not touch other IPC handlers or the generation pipeline.
- No `global.css` / token changes.

## Steps

### 1. `FeedbackEntry` type + IPC contract (`src/shared/ipc.ts`)

Add near the top (after `VaultEntry`):

```ts
export interface FeedbackEntry {
  category: 'bug' | 'idea' | 'other'
  message: string
  /** ISO timestamp, set by the main process at write time. */
  createdAt?: string
  /** App version, set by the renderer. */
  appVersion?: string
}
```

Add to `PlanfoldApi`: `submitFeedback(entry: FeedbackEntry): Promise<void>`.
Add to `IPC`: `submitFeedback: 'feedback:submit'`.

### 2. Main module (`src/main/feedback.ts`)

Pure-ish, injectable for tests (take the directory as an argument; do NOT import
`electron` here so it is unit-testable):

```ts
import { promises as fs } from 'fs'
import { join } from 'path'
import type { FeedbackEntry } from '../shared/ipc'

export function feedbackPath(dir: string): string {
  return join(dir, 'feedback.json')
}

export async function readFeedback(dir: string): Promise<FeedbackEntry[]> {
  try {
    const raw = await fs.readFile(feedbackPath(dir), 'utf8')
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export async function appendFeedback(
  dir: string,
  entry: FeedbackEntry,
  now: () => string = () => new Date().toISOString()
): Promise<void> {
  const message = String(entry.message ?? '').trim()
  if (!message) throw new Error('Feedback message is empty')
  const category = entry.category === 'bug' || entry.category === 'idea' ? entry.category : 'other'
  const list = await readFeedback(dir)
  list.push({ category, message, appVersion: entry.appVersion, createdAt: now() })
  await fs.writeFile(feedbackPath(dir), JSON.stringify(list, null, 2), 'utf8')
}
```

### 3. Main test (`src/main/feedback.test.ts`)

Use `os.tmpdir()` + a unique subdir (mkdtemp). Cover: append to a fresh dir
creates the file with one entry; a second append accumulates; empty/whitespace
message throws; an unknown category is coerced to `'other'`; `createdAt` is set
from the injected `now`. Clean up the temp dir in `afterEach`.

### 4. Wire the handler (`src/main/index.ts`)

Import `appendFeedback` and add inside `registerIpc()` (place it near the other
`ipcMain.handle` calls):

```ts
ipcMain.handle(IPC.submitFeedback, (_event, entry: FeedbackEntry) =>
  appendFeedback(app.getPath('userData'), entry)
)
```

Add the `FeedbackEntry` import to the existing `import type { … } from '../shared/...'`
lines as appropriate (it lives in `../shared/ipc`).

### 5. Preload (`src/preload/index.ts`)

Add to the `api` object: `submitFeedback: (entry) => ipcRenderer.invoke(IPC.submitFeedback, entry)`.

### 6. `FeedbackDialog.tsx`

A controlled component: `{ open: boolean; onOpenChange: (o: boolean) => void }`.
Use the `@ui` Dialog primitives (match `KeyboardShortcutsDialog.tsx` for the
exact import names and structure — read that file; it already uses the Dialog).
Contents:
- A heading "Send feedback".
- A category selector: three options bug / idea / other. Use the existing
  `SingleSelect` from `@ui` (or `ToggleGroup`) — pick whichever matches the
  pattern in the codebase; `SingleSelect` takes `{ value, onValueChange, options:
  [{value,label}], ariaLabel }`.
- A `Textarea` (from `@ui`) for the message, `aria-label="Feedback message"`.
- A primary "Send" `Button` (disabled while the message is empty or while
  submitting) and a ghost "Cancel" `Button`.
- On send: call `window.planfold.submitFeedback({ category, message,
  appVersion: APP_VERSION })` where `APP_VERSION` comes from
  `src/renderer/src/version.ts` (grep it — `App.tsx` already imports
  `APP_VERSION` from there). On success, clear the message and close. On error,
  show an inline `role="alert"` message and keep the dialog open.
- All styling via Tailwind utilities + existing tokens, mirroring
  `KeyboardShortcutsDialog`.

### 7. Wire into `App.tsx`

- Add state: `const [feedbackOpen, setFeedbackOpen] = useState(false)`.
- Change the Feedback `DropdownMenuItem` to
  `onSelect={() => setFeedbackOpen(true)}` (keep the icon + label).
- Render `<FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} />`
  next to the existing `<KeyboardShortcutsDialog … />` near the end of the JSX.
- Import `FeedbackDialog`.

### 8. Component test (`FeedbackDialog.test.tsx`)

Render with `open`, mock `window.planfold.submitFeedback` (resolve), type a
message, click Send, assert `submitFeedback` was called with the message and a
category, and that `onOpenChange(false)` fired. Add an empty-message case
asserting Send is disabled. Follow `KeyboardShortcutsDialog.test.tsx` for the
render harness.

## Verification (pnpm, from worktree root)

1. `pnpm install`
2. `pnpm typecheck` → clean
3. `pnpm test` → all green incl. the new tests
4. `pnpm lint` → clean
5. `pnpm build` → succeeds

## Done criteria

- `appendFeedback` writes/accumulates `feedback.json` and rejects empty messages
  (covered by `feedback.test.ts`).
- The Help → Feedback item opens a working dialog that calls `submitFeedback`.
- `pnpm typecheck` + `pnpm test` pass.

## Maintenance notes

The persistence sink is a single function (`appendFeedback`); swapping local
JSON for an HTTP POST later is a one-file change behind the same IPC. If a
future plan adds a "view feedback" admin screen, expose `readFeedback` via a new
read IPC.

## STOP conditions

- If the `@ui` Dialog does not expose the props you expect, read
  `src/renderer/src/ui/Dialog.tsx` + `KeyboardShortcutsDialog.tsx` and mirror
  them exactly — do not hand-roll a modal.
- If wiring the handler would require changing an unrelated handler's signature,
  STOP and report.
