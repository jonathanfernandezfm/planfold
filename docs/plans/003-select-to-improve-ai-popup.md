# Plan 003: Select-to-Improve — floating "Ask AI" popup on text selection

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat b670434..HEAD -- src/renderer/src/components/PlanDocument.tsx src/renderer/src/App.tsx src/renderer/src/theme/global.css src/renderer/src/components/Composer.tsx src/main/agent/runner.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition. If `App.tsx`'s revise flow
> (`submitComposer`, `gen.start`, the "persist a finished generation" effect)
> has been restructured away from what is quoted below, **STOP and report** —
> this plan piggybacks on that exact flow.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED
- **Depends on**: none
- **Category**: direction
- **Planned at**: commit `b670434`, 2026-06-25

## Why this matters

When the user selects text inside an open plan document, a small floating icon should appear next to the selection. Clicking it opens a tiny popup with a text input ("Ask AI to change this…") plus a few one-click presets. Submitting routes the request through the app's **existing** whole-plan revise pipeline, scoped to the selected excerpt, and the document re-generates/streams exactly the way the composer's "Ask AI to change this plan…" already does today.

**This is the foundational plan of two.** It also builds the two shared pieces that the sibling plan (`004-section-hover-ask-ai.md`) depends on:

1. the reusable `AskAiPopover` component, and
2. the App-level `askAi(instruction, focus)` handler wired through `PlanDocument`'s new `onAskAi` prop.

## Current state

**Tech stack:** Electron + React 18 + TypeScript, electron-vite, Vitest + React Testing Library. UI primitives live under `src/renderer/src/ui` and are re-exported from the `@ui` alias (Radix-backed, Tailwind-styled). Layout/block styling is hand-written classic CSS in `src/renderer/src/theme/global.css`. `@shared` → `src/shared`. Run all commands from repo root `E:\development\projects\planfold`.

### Background: how revising a plan already works (do not re-architect this)

The whole "ask AI to change the plan" capability already exists end to end. This plan adds a second, scoped _entry point_ into it — it does **not** add a new AI mode, IPC channel, or streaming path.

The current flow (read these to understand, do not change their internals):

1. **`src/renderer/src/components/Composer.tsx`** — in `revise` mode shows the placeholder "Ask AI to change this plan…". On submit it calls `onSubmit({ task, model, effort, contextDirs })`. Model/effort/contextDirs are persisted to `localStorage` under the key `planfold.genDefaults` (see `Composer.tsx:28`, `loadDefaults` at `Composer.tsx:33-40`, and the `submit` at `Composer.tsx:80-85`).

2. **`src/renderer/src/App.tsx`** — `submitComposer` (`App.tsx:95-117`) handles revise. When a plan is open (`selectedPath` is set) it does:

   ```ts
   const contextDirs = config.contextDirs.length ? config.contextDirs : vaultDir ? [vaultDir] : []
   setStreamModel(config.model)
   if (selectedPath) {
     setReviseFallback(raw)
     setGeneratingPath(selectedPath)
     await gen.start({
       task: config.task,
       mode: 'revise',
       currentPlan: raw,
       model: config.model,
       effort: config.effort,
       contextDirs
     })
   }
   ```

3. **`gen` = `useGeneration()`** (`src/renderer/src/streaming/useGeneration.ts`) starts the run over IPC and accumulates streamed text into `gen.raw`.

4. While `isStreaming` is true (`selectedPath === generatingPath`, `App.tsx:187`), `App.tsx:215-224` renders `StreamingPlanView` **instead of** `PlanDocument`, so the whole document area shows the live stream.

5. When generation finishes, the effect at `App.tsx:46-71` writes `gen.raw` to `generatingPath` and clears `generatingPath`, which returns the view to `PlanDocument` with the updated content.

6. The actual prompt is built in **`src/main/agent/runner.ts`** (`buildPrompt`, `runner.ts:44-49`): for revise it sends `${req.task}\n\n--- CURRENT PLAN (revise this; output the full updated plan) ---\n${req.currentPlan}`. The `REVISE_CONTRACT` (`runner.ts:28-32`) instructs the model to "output the FULL updated plan, preserving parts not affected by the instruction." **This is exactly what we want for a scoped edit:** we put the selected excerpt and the instruction into `req.task`, and the model returns the whole updated plan.

**Net effect of "reuse whole-plan revise":** our new popup just produces a `task` string and calls the same `gen.start({ mode: 'revise', currentPlan: raw, ... })`. No `runner.ts`, no `src/main`, no IPC, no `src/shared` changes are needed in this plan.

### How the document renders (where the trigger mounts)

**`src/renderer/src/components/PlanDocument.tsx`** parses `raw` into `doc.blocks` and renders `<article className="doc">` with one element per block (`PlanDocument.tsx:34-61`). The selection layer mounts here, anchored to the `.doc` element.

### Repo conventions to match

- UI primitives come from `@ui` (Radix-backed). Reuse `Popover`, `PopoverTrigger`, `PopoverContent`, `Button`, `Textarea` — do not hand-roll.
- Tests use Vitest + React Testing Library + `@testing-library/user-event`; Radix popovers are opened by clicking the trigger and queried via `findBy*`. See `src/renderer/src/components/Composer.test.tsx` ("adds a context folder via the Radix popover" at `Composer.test.tsx:47-55`) as the structural pattern.

## Commands you will need

| Purpose   | Command          | Expected on success |
| --------- | ---------------- | ------------------- |
| Typecheck | `pnpm typecheck` | exit 0, no errors   |
| Tests     | `pnpm test`      | all pass (Vitest)   |
| Build     | `pnpm build`     | completes           |
| Dev       | `pnpm dev`       | app opens           |

## Suggested executor toolkit

(Optional — use if available in your environment.)

- `vercel-react-best-practices` when writing the new React components/effects in Steps 1–2.

## Scope

**In scope:**

- **New:** `src/renderer/src/components/AskAiPopover.tsx` (shared; also used by Plan 004)
- **New:** `src/renderer/src/components/SelectionAsk.tsx`
- **New:** `src/renderer/src/components/AskAiPopover.test.tsx`
- **Edit:** `src/renderer/src/components/PlanDocument.tsx` (add optional `onAskAi` prop; mount `SelectionAsk`)
- **Edit:** `src/renderer/src/App.tsx` (add `askAi` handler; pass it to `PlanDocument`)
- **Edit:** `src/renderer/src/theme/global.css` (styles for the floating icon + popup)

**Out of scope** (do NOT touch, even though they look related):

- `src/main/**`, `src/preload/**`, `src/shared/**` — no AI/IPC/format changes. If you find yourself editing these, you have left the "reuse whole-plan revise" design; **STOP and report back**.
- `Composer.tsx` — leave the composer's own revise path alone.
- `StreamingPlanView.tsx`, `useGeneration.ts` — reused as-is.
- The `ui/Popover.tsx` primitive — reuse it, do not modify it.

## Git workflow

- Branch: `feat/select-to-improve`
- Commit per task using conventional commits, e.g. `feat(renderer): add AskAiPopover and selection layer`.
- Do NOT push or open a PR unless instructed.

---

## Steps

### Step 1: Build the shared `AskAiPopover` component

**File:** `src/renderer/src/components/AskAiPopover.tsx` (new)

This is a small popover with a multiline input, preset chips, and a Send button. It is presentation-only: it calls `onAsk(instruction)` with a trimmed, non-empty string and then closes + clears. The caller decides what "focus" the instruction applies to.

Reuse the existing primitives from `@ui`: `Popover`, `PopoverTrigger`, `PopoverContent`, `Button`, `Textarea` (these are all exported — see `src/renderer/src/ui/index.ts`). `PopoverContent` accepts `side`/`align` props (`src/renderer/src/ui/Popover.tsx:9-15`).

Create the component:

```tsx
import { useState } from 'react'
import { Popover, PopoverTrigger, PopoverContent, Button, Textarea } from '@ui'

const PRESETS = ['Improve the writing', 'Make it more concise', 'Fix grammar & clarity']

export function AskAiPopover({
  trigger,
  onAsk,
  side = 'top',
  align = 'end',
  open,
  onOpenChange
}: {
  trigger: React.ReactNode
  onAsk: (instruction: string) => void
  side?: 'top' | 'bottom' | 'left' | 'right'
  align?: 'start' | 'center' | 'end'
  open?: boolean
  onOpenChange?: (open: boolean) => void
}): JSX.Element {
  const [internalOpen, setInternalOpen] = useState(false)
  const isOpen = open ?? internalOpen
  const setOpen = onOpenChange ?? setInternalOpen
  const [text, setText] = useState('')

  const submit = (instruction: string): void => {
    const t = instruction.trim()
    if (!t) return
    onAsk(t)
    setText('')
    setOpen(false)
  }

  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent side={side} align={align} className="askai-pop">
        <Textarea
          className="askai-input"
          autoFocus
          rows={2}
          placeholder="Ask AI to change this…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit(text)
          }}
        />
        <div className="askai-presets">
          {PRESETS.map((p) => (
            <Button key={p} type="button" variant="ghost" size="sm" onClick={() => submit(p)}>
              {p}
            </Button>
          ))}
        </div>
        <div className="askai-actions">
          <Button type="button" size="sm" disabled={!text.trim()} onClick={() => submit(text)}>
            Send
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
```

Notes:

- The `open`/`onOpenChange` props are optional. Used uncontrolled (just `trigger` + `onAsk`) by the sibling hover plan; used controlled by `SelectionAsk` in Step 2 so the layer can keep the popup mounted while the input is focused.
- `Textarea` here is the `@ui` export — currently a native `<textarea>` wrapper (see commit `cac03a3`); pass `className`, `rows`, `value`, `onChange`, `onKeyDown`, `autoFocus`, `placeholder` straight through. If `Textarea` does **not** forward one of these props, fall back to a plain `<textarea>` with the same props and `className="askai-input"`.
- Ctrl/Cmd+Enter submits, mirroring the Composer (`Composer.tsx:101-103`).

**Verify**: `pnpm typecheck` → exit 0.

---

### Step 2: Build the selection layer `SelectionAsk`

**File:** `src/renderer/src/components/SelectionAsk.tsx` (new)

Watches text selection inside a container element. When there's a non-empty selection inside it, renders a small floating icon (the `AskAiPopover` trigger) pinned to the selection. Captures the selected text **at detection time** so it survives the selection being lost when the input gains focus.

Create the component:

```tsx
import { useEffect, useState } from 'react'
import { AskAiPopover } from './AskAiPopover'

export function SelectionAsk({
  containerRef,
  onAsk
}: {
  containerRef: React.RefObject<HTMLElement>
  onAsk: (instruction: string, focus: string) => void
}): JSX.Element | null {
  const [sel, setSel] = useState<{ text: string; top: number; left: number } | null>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const update = (): void => {
      if (open) return // keep the popup mounted/positioned while it's open
      const s = document.getSelection()
      const container = containerRef.current
      if (!s || s.isCollapsed || !container) {
        setSel(null)
        return
      }
      const text = s.toString().trim()
      const anchor = s.anchorNode
      if (!text || !anchor || !container.contains(anchor)) {
        setSel(null)
        return
      }
      const rect = s.getRangeAt(0).getBoundingClientRect()
      setSel({ text, top: rect.top, left: rect.right })
    }
    document.addEventListener('selectionchange', update)
    // capture phase so we react to scrolls in the document scroll container too
    window.addEventListener('scroll', update, true)
    return () => {
      document.removeEventListener('selectionchange', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [containerRef, open])

  if (!sel) return null

  // position:fixed → use viewport coordinates from getBoundingClientRect directly
  return (
    <div className="sel-ask" style={{ position: 'fixed', top: sel.top - 6, left: sel.left + 6 }}>
      <AskAiPopover
        open={open}
        onOpenChange={setOpen}
        side="top"
        align="start"
        onAsk={(instruction) => onAsk(instruction, sel.text)}
        trigger={
          <button type="button" className="sel-ask-btn" aria-label="Ask AI to change selection">
            ✦
          </button>
        }
      />
    </div>
  )
}
```

Why it's shaped this way:

- **`if (open) return`** — once the popup opens, focusing the input changes the document selection (the caret moves into the textarea, whose node is not inside `container`). Without this guard the icon would unmount mid-interaction. The captured `sel.text` is closed over by `onAsk`, so the excerpt is preserved.
- **`position: fixed` + viewport rect** — avoids scroll-offset math. The icon tracks the selection in viewport space; the `scroll` listener (capture phase) repositions/clears it as the document scrolls.
- We anchor to `anchorNode`; selections that start inside the document are accepted even if they extend slightly past it. That is acceptable — the excerpt text is what matters, not exact bounds.

**Verify**: `pnpm typecheck` → exit 0.

---

### Step 3: Wire `onAskAi` through `PlanDocument` and mount the layer

**File:** `src/renderer/src/components/PlanDocument.tsx`

Add `useRef` to the React import (line 1 currently `import { useMemo } from 'react'`) → `import { useMemo, useRef } from 'react'`.

Add the import:

```tsx
import { SelectionAsk } from './SelectionAsk'
```

Add an optional prop to the signature (currently `PlanDocument.tsx:16-24`):

```tsx
export function PlanDocument({
  raw,
  onChange,
  editable = true,
  onAskAi
}: {
  raw: string
  onChange: (nextRaw: string) => void | Promise<void>
  editable?: boolean
  onAskAi?: (instruction: string, focus: string) => void
}): JSX.Element {
```

Change the returned `<article className="doc">…</article>` (currently `PlanDocument.tsx:34-61`) so the article carries a ref and `SelectionAsk` is mounted as a sibling. Wrap in a fragment:

```tsx
const docRef = useRef<HTMLElement>(null)

return (
  <>
    <article className="doc" ref={docRef}>
      {doc.blocks.map((block, i) => {
        /* unchanged switch */
      })}
    </article>
    {onAskAi && <SelectionAsk containerRef={docRef} onAsk={onAskAi} />}
  </>
)
```

Leave the block-rendering `switch` exactly as it is. Do not change `editProse`, `selectFork`, `toggleTask`.

**Verify**: `pnpm typecheck` → exit 0.

---

### Step 4: Implement the App-level `askAi` handler

**File:** `src/renderer/src/App.tsx`

This handler mirrors the revise branch of `submitComposer` (`App.tsx:95-117`), but builds a _scoped_ task string and reads model/effort/contextDirs from the same `localStorage` defaults the Composer writes (`planfold.genDefaults`).

#### 4a. Add a defaults reader and a scoped-task builder

Near the top-level helpers in `App.tsx` (next to `deriveTitle`/`loadRailWidth`, `App.tsx:10-17`), add:

```ts
import type { Effort } from '@shared/agent'

function loadGenDefaults(): { model: string; effort: Effort; contextDirs: string[] } {
  try {
    const d = JSON.parse(localStorage.getItem('planfold.genDefaults') ?? '') as Partial<{
      model: string
      effort: Effort
      contextDirs: string[]
    }>
    return {
      model: d.model ?? 'claude-opus-4-8',
      effort: d.effort ?? 'medium',
      contextDirs: d.contextDirs ?? []
    }
  } catch {
    return { model: 'claude-opus-4-8', effort: 'medium', contextDirs: [] }
  }
}

function buildScopedTask(instruction: string, focus: string): string {
  return [
    instruction,
    '',
    'Apply this change ONLY to the following excerpt from the plan. Leave the rest of the plan unchanged. Output the full updated plan.',
    '',
    '--- EXCERPT TO CHANGE ---',
    focus
  ].join('\n')
}
```

(If `Effort` is already imported in `App.tsx`, don't duplicate the import — add the type to the existing import line.)

#### 4b. Add the `askAi` handler inside the `App` component

Place it next to `submitComposer` (after `App.tsx:117`):

```ts
const askAi = async (instruction: string, focus: string): Promise<void> => {
  if (!selectedPath) return
  if (generatingPath !== null) return // a generation is already running; ignore
  const trimmed = instruction.trim()
  if (!trimmed) return
  const d = loadGenDefaults()
  const contextDirs = d.contextDirs.length ? d.contextDirs : vaultDir ? [vaultDir] : []
  setStreamModel(d.model)
  setReviseFallback(raw)
  setGeneratingPath(selectedPath)
  await gen.start({
    task: buildScopedTask(trimmed, focus),
    mode: 'revise',
    currentPlan: raw,
    model: d.model,
    effort: d.effort,
    contextDirs
  })
}
```

#### 4c. Pass `onAskAi` to the editable `PlanDocument`

Find the editable render (currently `App.tsx:225-226`):

```tsx
) : selectedPath ? (
  <PlanDocument raw={raw} onChange={onChange} />
```

Change to:

```tsx
) : selectedPath ? (
  <PlanDocument raw={raw} onChange={onChange} onAskAi={askAi} />
```

**Do not** pass `onAskAi` to the `StreamingPlanView` path or anywhere `editable={false}` — triggers must be absent while streaming. (`StreamingPlanView` renders its own read-only `PlanDocument` without `onAskAi`, so this is automatic.)

**Verify**:

- `pnpm typecheck` → exit 0.
- `pnpm test` → all pass (the existing `App.test.tsx` must still pass unchanged — confirm the revise test around the "revise without blanking" case still works; if it fails because of your edits, STOP and report).

---

### Step 5: Styles

**File:** `src/renderer/src/theme/global.css`

Append a small section at the end of the file (after the `.editable-inline` rules near `global.css:199-202`). Use the existing CSS custom properties (`--accent:#5B53E0`, `--accent-soft:#EEEDFB`, `--line`, `--card`) for consistency.

```css
/* ask-AI: floating selection trigger + popup */
.sel-ask {
  z-index: 40;
}
.sel-ask-btn,
.block-ask-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: var(--ui);
  font-size: 12px;
  line-height: 1;
  color: #fff;
  background: var(--accent);
  border: none;
  border-radius: 8px;
  padding: 6px 8px;
  cursor: pointer;
  box-shadow: 0 6px 18px rgba(91, 83, 224, 0.3);
  transition:
    transform 0.05s ease,
    opacity 0.12s ease;
}
.sel-ask-btn:hover,
.block-ask-btn:hover {
  transform: translateY(-1px);
}

.askai-pop {
  min-width: 280px;
  gap: 8px;
  padding: 10px;
}
.askai-input {
  width: 100%;
  resize: none;
  font-family: var(--ui);
  font-size: 13px;
  line-height: 1.4;
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 7px 9px;
  background: #fff;
  outline: none;
}
.askai-input:focus {
  border-color: #cfc9f4;
  box-shadow: 0 0 0 3px rgba(91, 83, 224, 0.1);
}
.askai-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.askai-actions {
  display: flex;
  justify-content: flex-end;
}
```

Notes:

- `.block-ask-btn` is styled here too so the sibling hover plan (Plan 004) needs no CSS for the button itself. Harmless if that plan never ships.
- `PopoverContent` already supplies the popup chrome (border, radius, shadow, `z-30`) via Tailwind in `ui/Popover.tsx`; `.askai-pop` only adds sizing/spacing. Keep `.sel-ask` `z-index` above document content; the popover content itself portals to `<body>`.

**Verify**:

- `pnpm typecheck` → exit 0; `pnpm build` → completes.
- Manual (`pnpm dev`, open a plan):
  - Select a few words of prose → a "✦" icon appears next to the selection.
  - Click it → a popup with a text box, three preset chips, and Send appears.
  - Type "make this a single sentence" and press Ctrl/Cmd+Enter (or click Send) → the view switches to the streaming document and a revised plan streams in, then saves (the icon/popup are gone during streaming because `PlanDocument` is unmounted).
  - Click a preset chip (e.g. "Make it more concise") with no typed text → it submits immediately.
  - Selecting text, then clicking elsewhere to clear the selection → the icon disappears.
  - Scrolling the document with text selected → the icon tracks / disappears, it does not get stranded mid-page.

---

## Test plan

Add **`src/renderer/src/components/AskAiPopover.test.tsx`**, following the patterns in `src/renderer/src/components/Composer.test.tsx` (Vitest + React Testing Library + `@testing-library/user-event`; Radix popovers are opened by clicking the trigger and queried via `findBy*`, see the "adds a context folder via the Radix popover" test at `Composer.test.tsx:47-55`).

Cover at minimum:

1. Clicking the trigger opens the popup and shows the placeholder `Ask AI to change this…`.
2. Typing an instruction and clicking **Send** calls `onAsk` with the trimmed instruction.
3. Clicking a preset chip (e.g. `Make it more concise`) calls `onAsk` with that preset string.
4. `onAsk` is **not** called when the input is empty and Send is clicked (Send is disabled).

Example skeleton:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AskAiPopover } from './AskAiPopover'

const open = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: /open/i }))

describe('AskAiPopover', () => {
  it('submits a typed instruction', async () => {
    const user = userEvent.setup()
    const onAsk = vi.fn()
    render(<AskAiPopover onAsk={onAsk} trigger={<button type="button">open</button>} />)
    await open(user)
    const input = await screen.findByPlaceholderText(/Ask AI to change this/)
    await user.type(input, 'shorten this')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(onAsk).toHaveBeenCalledWith('shorten this')
  })
})
```

Do **not** add tests for `SelectionAsk`'s selection geometry — `window.getSelection().getRangeAt(0).getBoundingClientRect()` is not meaningfully implemented under jsdom, so a geometry test would assert nothing real. The manual checks in Step 5 cover it. If you want a non-geometry guard, you may test that `SelectionAsk` renders `null` when there is no selection.

There are no unit tests for CSS in this repo — do not add one.

---

## Done criteria

Machine + visual. ALL must hold:

- [ ] `git diff --name-only` shows only: `AskAiPopover.tsx`, `SelectionAsk.tsx`, `AskAiPopover.test.tsx`, `PlanDocument.tsx`, `App.tsx`, `theme/global.css` (all under `src/renderer/src/...`). **No file under `src/main`, `src/preload`, or `src/shared` is modified.**
- [ ] `pnpm typecheck` passes.
- [ ] `pnpm test` passes, including the new `AskAiPopover.test.tsx` and all pre-existing tests unchanged.
- [ ] `pnpm build` completes.
- [ ] All manual checks in Step 5 confirmed.
- [ ] `docs/plans/README.md` status row updated.

---

## STOP conditions

Stop and report back (do not improvise) if:

- The code at the locations in "Current state" doesn't match the excerpts (the codebase has drifted since this plan was written — especially `App.tsx`'s revise flow).
- If `runner.ts`'s revise prompt/contract no longer accepts an instruction-then-plan shape (Background step 6 quote is stale) — do not modify `src/main`.
- If `@ui`'s `Textarea` cannot accept the props in Step 1, fall back to a native `<textarea className="askai-input" …>` and note it; do not edit the `@ui` primitive. (This fallback is allowed and is not itself a STOP.)
- If mounting `SelectionAsk` causes the existing `App.test.tsx` or `PlanDocument`-related tests to fail in a way you can't trace to your own change — report with the failing output.
- You find yourself needing to edit any file under `src/main`, `src/preload`, or `src/shared` — that means you've left the "reuse whole-plan revise" design.

---

## Maintenance notes

- This feature is a thin entry point onto the revise pipeline. If the team later builds a **surgical in-place block edit** (the alternative that was declined), `AskAiPopover` is reusable as-is; only the App handler (`askAi`) and the streaming path would change.
- `buildScopedTask` is a prompt heuristic — the model still returns the _whole_ plan. If revisions start drifting outside the excerpt, tune the wording in `buildScopedTask` (renderer-only) before touching the contract in `runner.ts`.
- `loadGenDefaults` duplicates the shape of `Composer.tsx:loadDefaults`. If the defaults schema changes, update both (or extract a shared helper under `src/renderer/src`).
- The `selectionchange` + capture-phase `scroll` listeners are global; keep the `if (open) return` guard or the popup will fight the user's focus.
- Selection (`SelectionAsk`) and the per-block hover button (Plan 004's `BlockShell`) both funnel into the same `onAskAi`/`askAi` path; keep them consistent — a change to the scoped-revise prompt should serve both.
