# Plan 163 — Feedback forwarding to backend service (Help → Feedback dialog)

**Planned against commit e25bc94**

## Goal

Wire the inert Help → Feedback `DropdownMenuItem` in `App.tsx` (line ~792) to a
`FeedbackDialog` that collects a category (bug/idea/other), a message, and an
optional contact email, then POSTs to the backend service's `/feedback` endpoint
via a new `feedback:submit` IPC channel. Failures are surfaced inline — never
thrown to the user or lost silently.

## Why

The Help menu has had a "Feedback" item since plan 009 (shipped), but it has been
completely inert. This plan gives users a lightweight voice into the product without
requiring an account, a telemetry SDK, or any automatic identity collection.

## Current state

### Help dropdown in App.tsx (lines ~761–801, commit e25bc94)

```tsx
<DropdownMenuItem className="flex items-center gap-2">
  <ChatLines width={14} height={14} aria-hidden />
  Feedback
</DropdownMenuItem>
```

No `onSelect` handler, no dialog state. This is the exact item to wire.

### IPC surface (src/shared/ipc.ts, commit e25bc94)

`PlanfoldApi` has 24 methods and `IPC` has 24 channel constants; both lists need
a `feedbackSubmit` / `'feedback:submit'` append.

### Preload (src/preload/index.ts, commit e25bc94)

Maps every `PlanfoldApi` method to `ipcRenderer.invoke(IPC.<key>, ...)`. A single
`submitFeedback` line must be appended.

### Main process (src/main/index.ts, commit e25bc94)

`registerIpc()` ends with the `backendStatus` block (lines ~238–251) and the
`listBranches` block (~232–236). The new `ipcMain.handle(IPC.feedbackSubmit, ...)`
is appended after `backendStatus`.

## Backend contract (plan 160 – consumed here)

Base URL: `process.env.PLANFOLD_BACKEND_URL ?? 'http://localhost:8787'`

```
POST /feedback
Body: { category: "bug"|"idea"|"other", message: string, contact?: string, appVersion?: string }
→ 202  { ok: true, id: string }
→ 400  { error: "invalid" }
```

Network/timeout failure → `{ ok: false, error: 'offline' }` (non-throwing; shown in dialog).

## Plan-111 overlap note

Plan 111 ("Feedback capture — local JSON backend") is **IN PROGRESS** on its own
branch (`PR #53`). It adds `src/main/feedback.ts` with a *local JSON file store*
and the same `feedback:submit` IPC channel. **This plan (163) is the remote-send
path** — it POSTs to the backend service. Both plans create `feedback.ts`; the
maintainer will need to reconcile once both land:

- Option A: merge `feedback.ts` so it both writes locally AND posts remotely.
- Option B: rename one of the files and split responsibilities.
- Option C: make the remote post a plugin/hook on the local store.

Do NOT depend on plan 111. Build self-contained against the backend.

## Ordered implementation steps

### Step 1 — `src/main/backend.ts`

Tiny module: `backendBaseUrl()` reads `process.env.PLANFOLD_BACKEND_URL` with a
fallback; `backendFetch(path, opts)` wraps `fetch`. Export only what is needed so
siblings can add their own exports cleanly.

### Step 2 — `src/main/feedback.ts`

`submitFeedback(input: { category, message, contact? })`:
- Validate: `category` ∈ `{'bug','idea','other'}`, `message` non-empty and ≤5000 chars.
  Returns `{ ok: false, error: 'invalid' }` without hitting the network.
- Reads app version from `package.json` via `createRequire` (mirrors how
  `src/renderer/src/version.ts` does it: `import pkg from '../../../package.json'`).
- POSTs to `/feedback` with JSON `{ category, message, contact?, appVersion }`.
- Network failure → `{ ok: false, error: 'offline' }`.
- 400 response → `{ ok: false, error: 'invalid' }`.
- 202 response → `{ ok: true, id: string }`.

### Step 3 — IPC wiring

1. `src/shared/ipc.ts`: append `submitFeedback(...)` to `PlanfoldApi` and
   `feedbackSubmit: 'feedback:submit'` to `IPC`.
2. `src/preload/index.ts`: append `submitFeedback: (input) => ipcRenderer.invoke(IPC.feedbackSubmit, input)`.
3. `src/main/index.ts`: import `submitFeedback` from `'./feedback'`; append handler that
   validates input types at the boundary then delegates.

### Step 4 — Renderer: `FeedbackDialog` component

`src/renderer/src/components/FeedbackDialog.tsx`:
- Radix `Dialog` via `@ui` (same pattern as `KeyboardShortcutsDialog`).
- Props: `open: boolean`, `onOpenChange(open: boolean): void`.
- State: `category` (default `'bug'`), `message`, `contact`, `status: 'idle'|'submitting'|'success'|'error'`, `errorMsg`.
- Layout: `DialogTitle` "Send feedback", a `<select>` for category, a `<textarea>` for
  message (required, maxLength 5000), an `<input>` for optional contact, Submit + Cancel buttons.
- On submit: disable form, call `window.planfold.submitFeedback(...)`, branch on result.
  Success → show "Thanks — sent" message; error → show inline error string.
- Styling: Tailwind utilities only. No global.css selectors. No `dark:` variants.

### Step 5 — Wire in App.tsx

In `App.tsx`:
- Add `feedbackOpen` state (boolean, default `false`).
- Change the inert Feedback `DropdownMenuItem` to `onSelect={() => setFeedbackOpen(true)}`.
- Render `<FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} />` alongside
  `<KeyboardShortcutsDialog>` and `<QuickOpen>`.

### Step 6 — Tests

- `src/main/feedback.test.ts` — mock `fetch`; test valid submit / invalid inputs / network failure.
- `src/renderer/src/components/FeedbackDialog.test.tsx` — mock `window.planfold.submitFeedback`;
  assert IPC called with typed values; renders success; renders error.
- `src/main/ipc.test.ts` extension — `describe('IPC.feedbackSubmit', ...)` characterization.

## Verification commands (from worktree root)

```
pnpm typecheck
pnpm test
pnpm build
```

All must pass with zero errors/failures.

## In scope

- `src/main/backend.ts` (new)
- `src/main/feedback.ts` (new)
- `src/shared/ipc.ts` (append)
- `src/preload/index.ts` (append)
- `src/main/index.ts` (import + handle append)
- `src/renderer/src/components/FeedbackDialog.tsx` (new)
- `src/renderer/src/App.tsx` (minimal wiring)
- Tests: `feedback.test.ts`, `FeedbackDialog.test.tsx`, ipc.test.ts extension
- `docs/plans/163-feedback-forwarding.md` (this file)
- `docs/plans/README.md` (status row append)

## Out of scope

- Local JSON storage (plan 111)
- Authentication / user identity
- Telemetry or automatic data collection beyond what user types
- Rate limiting UI
- Email validation (contact is free-form)

## Test plan

| Test | What it covers |
|------|---------------|
| `submitFeedback` — valid input | Network mock returns 202; function returns `{ ok:true, id }` |
| `submitFeedback` — invalid category | Returns `{ ok:false, error:'invalid' }` before fetch is called |
| `submitFeedback` — empty message | Returns `{ ok:false, error:'invalid' }` before fetch is called |
| `submitFeedback` — message >5000 chars | Returns `{ ok:false, error:'invalid' }` before fetch is called |
| `submitFeedback` — network failure | Returns `{ ok:false, error:'offline' }` without throwing |
| `FeedbackDialog` — submit calls IPC | `window.planfold.submitFeedback` called with category/message/contact |
| `FeedbackDialog` — success | Renders "Thanks — sent" after successful submit |
| `FeedbackDialog` — error | Renders error message after failed submit |
| IPC handler `feedback:submit` | Registered in `registerIpc()`; delegates to `submitFeedback` |

## STOP conditions

- If `pnpm typecheck` fails for reasons unrelated to this plan, stop and report.
- If plan 111's branch has already been merged and created a conflicting `feedback.ts`,
  stop and describe the conflict precisely.
- Do not add automatic identity, telemetry, or fingerprinting.
