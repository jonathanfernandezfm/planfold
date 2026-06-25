# Plan 004: Section hover — top-right "Ask AI" button on every block

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat b670434..HEAD -- src/renderer/src/components/PlanDocument.tsx src/renderer/src/theme/global.css src/shared/plan-format/serialize.ts src/shared/plan-format/types.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition. (Note: Plan 003 will have advanced
> HEAD and edited `PlanDocument.tsx` / `global.css` — that's expected and
> required; see "Depends on".)

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED
- **Depends on**: `docs/plans/003-select-to-improve-ai-popup.md`
- **Category**: direction
- **Planned at**: commit `b670434`, 2026-06-25

## Why this matters

When the user hovers over any section (block) of an open plan, a small "✦ Ask AI" button should fade in at the **top-right corner of that block**. Clicking it opens the same popup as the selection feature; submitting routes through the existing whole-plan revise pipeline, scoped to that block's content. This gives a discoverable, per-section entry point to AI edits that complements the selection-driven one from Plan 003.

**DEPENDENCY — this plan requires `003-select-to-improve-ai-popup.md` to be implemented first.** It reuses three things that plan creates:

1. **`src/renderer/src/components/AskAiPopover.tsx`** — exporting `AskAiPopover({ trigger, onAsk, side, align, open?, onOpenChange? })`, where `onAsk: (instruction: string) => void`.
2. **`PlanDocument`'s `onAskAi?: (instruction: string, focus: string) => void` prop**, already wired in `App.tsx` to the App-level `askAi` handler that runs a scoped revise.
3. The CSS class **`.block-ask-btn`** (already added to `global.css` by the foundational plan).

If any of those three do not exist when you start, **STOP** and implement `003-select-to-improve-ai-popup.md` first.

## Current state

**Tech stack:** Electron + React 18 + TypeScript, electron-vite, Vitest + React Testing Library. UI primitives via `@ui`; classic CSS in `src/renderer/src/theme/global.css`; plan format helpers via `@shared/plan-format`. Run commands from repo root `E:\development\projects\planfold`.

### Background: how blocks render today

**`src/renderer/src/components/PlanDocument.tsx`** maps `doc.blocks` to one element each inside `<article className="doc">` (`PlanDocument.tsx:34-61`). Each block kind renders a single root element with its own class: prose → `.prose` (`.prose.editable-inline` when editable), fork → `.fork`, tasks → `.tasks`, diagram → `.vblock`. There is **no per-section wrapper today** — blocks are direct children of `.doc`.

To put a hover button at a block's top-right, we wrap each block in a positioned shell. **The closest unit to a "section" in this data model is a block** (the plan format is a flat `Block[]` — see `src/shared/plan-format/types.ts:23-31`; there is no nested section object). The decision for this feature is: **every block gets the button.**

The block's content for the AI is its serialized markdown, available via `serializeBlock(block)` (exported from `@shared/plan-format` — see `src/shared/plan-format/index.ts:3` and `src/shared/plan-format/serialize.ts:11-33`). That string is passed as the `focus` argument to `onAskAi`, which the App handler embeds in the scoped revise prompt.

**Layout caution (important):** wrapping each block in a `<div>` changes how vertical margins collapse. Today, spacing between blocks comes from each block's own margins collapsing with its neighbours. Once each block sits inside its own wrapper, those margins no longer collapse across the wrapper boundary, which would roughly **double** the gaps. Step 3's CSS deliberately fixes this by moving inter-block spacing onto the shell and resetting the inner block margins. Do not skip it, and verify spacing visually.

## Commands you will need

| Purpose   | Command          | Expected on success |
| --------- | ---------------- | ------------------- |
| Typecheck | `pnpm typecheck` | exit 0, no errors   |
| Tests     | `pnpm test`      | all pass (Vitest)   |
| Build     | `pnpm build`     | completes           |
| Dev       | `pnpm dev`       | app opens           |

## Scope

**In scope:**

- **New:** `src/renderer/src/components/BlockShell.tsx`
- **New:** `src/renderer/src/components/BlockShell.test.tsx`
- **Edit:** `src/renderer/src/components/PlanDocument.tsx` (wrap each block; pass per-block `onAsk`)
- **Edit:** `src/renderer/src/theme/global.css` (shell + hover-button positioning + spacing reset)

**Out of scope** (do NOT touch, even though they look related):

- `AskAiPopover.tsx`, `SelectionAsk.tsx`, `App.tsx` — already done by Plan 003; reuse, don't edit. (You will **not** need to change `App.tsx`: `onAskAi` is already passed to the editable `PlanDocument`.)
- `src/main/**`, `src/preload/**`, `src/shared/**` — no AI/IPC/format changes.
- The individual block components (`Prose.tsx`, `ProseEditable.tsx`, `ForkBlock.tsx`, `TaskList.tsx`, `DiagramBlock.tsx`) — they render unchanged inside the shell.

## Git workflow

- Branch: `feat/section-hover-ask-ai`
- Commit per step using conventional commits, e.g. `feat(renderer): add per-block hover Ask AI button`.
- Do NOT push or open a PR unless instructed.

---

## Steps

### Step 1: Build `BlockShell`

**File:** `src/renderer/src/components/BlockShell.tsx` (new)

A positioned wrapper that renders its children plus, when `onAsk` is provided, a hover-revealed "Ask AI" button in the top-right using the shared `AskAiPopover`.

```tsx
import { AskAiPopover } from './AskAiPopover'

export function BlockShell({
  children,
  onAsk
}: {
  children: React.ReactNode
  onAsk?: (instruction: string) => void
}): JSX.Element {
  return (
    <div className="block-shell">
      {children}
      {onAsk && (
        <div className="block-ask">
          <AskAiPopover
            side="bottom"
            align="end"
            onAsk={onAsk}
            trigger={
              <button
                type="button"
                className="block-ask-btn"
                aria-label="Ask AI to change this section"
              >
                ✦ Ask AI
              </button>
            }
          />
        </div>
      )}
    </div>
  )
}
```

Notes:

- Uncontrolled `AskAiPopover` (no `open`/`onOpenChange`) — Radix manages open/close itself. Once open, the button stays visible because the popover keeps the trigger mounted regardless of hover (Radix renders the content in a portal; the trigger stays in the DOM).
- `.block-ask-btn` styling is already defined by Plan 003; Step 3 only adds the positioning wrapper (`.block-shell`, `.block-ask`) and the spacing reset.

**Verify**: `pnpm typecheck` → exit 0.

---

### Step 2: Wrap blocks in `PlanDocument`

**File:** `src/renderer/src/components/PlanDocument.tsx`

#### 2.1 — Imports

Add `serializeBlock` to the existing `@shared/plan-format` import (currently `PlanDocument.tsx:2-8`):

```tsx
import {
  parsePlan,
  serializePlan,
  serializeBlock,
  withForkSelection,
  withTaskStatus,
  withProseEdit
} from '@shared/plan-format'
```

Add:

```tsx
import { BlockShell } from './BlockShell'
```

#### 2.2 — Wrap each rendered block

The current map renders the block element directly with `key={i}` on the block element (`PlanDocument.tsx:36-59`). Refactor so each block is rendered into a `BlockShell` that carries the `key`, and the per-block `onAsk` closes over that block's serialized markdown. Keep the existing `switch` body intact — only move the `key` to the shell and wrap the result.

Replace the `{doc.blocks.map((block, i) => { switch … })}` body with:

```tsx
{
  doc.blocks.map((block, i) => {
    const inner = ((): JSX.Element => {
      switch (block.kind) {
        case 'prose':
          return editable ? (
            <ProseEditable markdown={block.markdown} onEdit={(md) => editProse(i, md)} />
          ) : (
            <Prose markdown={block.markdown} />
          )
        case 'fork':
          return (
            <ForkBlock
              question={block.question}
              options={block.options}
              why={block.why}
              onSelect={(id) => selectFork(i, id)}
            />
          )
        case 'tasks':
          return <TaskList items={block.items} onToggle={(j, next) => toggleTask(i, j, next)} />
        case 'diagram':
          return <DiagramBlock diagramKind={block.diagramKind} source={block.source} />
      }
    })()
    return (
      <BlockShell
        key={i}
        onAsk={onAskAi ? (instruction) => onAskAi(instruction, serializeBlock(block)) : undefined}
      >
        {inner}
      </BlockShell>
    )
  })
}
```

Notes:

- The inner elements no longer need `key` (the `BlockShell` carries it). Remove the `key={i}` props from the inner elements as shown.
- `onAsk` is `undefined` when `onAskAi` is not provided (i.e. the read-only / streaming `PlanDocument`), so no button renders there — correct, since hovering should not offer AI edits mid-stream.
- `serializeBlock(block)` is computed lazily inside the callback (only when the user actually asks), so it costs nothing on render.

**Verify**: `pnpm typecheck` → exit 0.

---

### Step 3: Styles — positioning + spacing reset

**File:** `src/renderer/src/theme/global.css`

Append after the `.askai-*` rules added by Plan 003. **The spacing reset is mandatory** (see the Layout caution in Background).

```css
/* per-block hover "Ask AI" button */
.block-shell {
  position: relative;
  margin: 22px 0;
}
.block-shell:first-child {
  margin-top: 0;
}
.block-shell:last-child {
  margin-bottom: 0;
}

/* the block already owns its margins; the shell now owns inter-block rhythm */
.block-shell > .fork,
.block-shell > .tasks,
.block-shell > .vblock {
  margin: 0;
}
.block-shell > .prose > :first-child {
  margin-top: 0;
}
.block-shell > .prose > :last-child {
  margin-bottom: 0;
}

.block-ask {
  position: absolute;
  top: 4px;
  right: 0;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.12s ease;
}
.block-shell:hover .block-ask,
.block-shell:focus-within .block-ask {
  opacity: 1;
  pointer-events: auto;
}
```

Why each part:

- `.block-shell { margin: 22px 0 }` + zeroing the inner block margins re-establishes a single, predictable vertical rhythm now that margins can't collapse across wrappers. `22px` approximates the previous fork/diagram (`24px`) and tasks (`18px`) spacing; adjust within `18–24px` if the visual check shows it reads too tight/loose.
- The `.prose > :first-child/:last-child` resets only the prose's inner edges; they leave `.editable-inline`'s own `margin: 0 -12px` / hover highlight (`global.css:200-201`) intact, so the editable bleed-out and hover background still work.
- `.block-ask` is hidden (`opacity:0; pointer-events:none`) until the shell is hovered **or** contains focus (`:focus-within` keeps the button reachable by keyboard and stays visible while the popover input is focused).
- `top: 4px; right: 0` places the button at the block's top-right, inside the document's content column.

**Verify**:

- `pnpm typecheck` → exit 0; `pnpm build` → completes.
- Manual (`pnpm dev`, open a plan with a mix of prose, a fork, a task list, and ideally a diagram):
  - Hover any block → "✦ Ask AI" fades in at its top-right; moving the cursor away fades it out.
  - **Spacing check:** vertical gaps between blocks look essentially the same as before this change — not visibly doubled or cramped. If they look wrong, adjust the `22px` value or re-check the inner-margin reset; if you can't get it right, STOP and report.
  - Click the button on a prose block → the shared popup opens; type "tighten this section" → Send → the document switches to the streaming view and a revised plan streams in, then saves.
  - Click the button on a fork or task block → same popup; submitting revises the plan (the model receives that block's serialized markdown as the excerpt).
  - The button does **not** appear while a generation is streaming (the streaming view renders a read-only document with no `onAskAi`).
  - Editing prose inline still works (click into a paragraph, type, click out — it saves) and the hover highlight still appears.

---

## Test plan

Add **`src/renderer/src/components/BlockShell.test.tsx`** (Vitest + RTL + user-event, following `Composer.test.tsx` patterns):

1. Renders its children.
2. When `onAsk` is provided, the trigger button (`aria-label="Ask AI to change this section"`) is present; clicking it opens the popup, and submitting an instruction calls `onAsk` with the trimmed string.
3. When `onAsk` is omitted, no trigger button renders.

Example skeleton:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BlockShell } from './BlockShell'

describe('BlockShell', () => {
  it('renders children and no button without onAsk', () => {
    render(
      <BlockShell>
        <p>hello</p>
      </BlockShell>
    )
    expect(screen.getByText('hello')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ask AI/ })).toBeNull()
  })

  it('asks AI via the popup', async () => {
    const user = userEvent.setup()
    const onAsk = vi.fn()
    render(
      <BlockShell onAsk={onAsk}>
        <p>hi</p>
      </BlockShell>
    )
    await user.click(screen.getByRole('button', { name: /Ask AI to change this section/ }))
    const input = await screen.findByPlaceholderText(/Ask AI to change this/)
    await user.type(input, 'tighten this')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(onAsk).toHaveBeenCalledWith('tighten this')
  })
})
```

Note: hover-driven `opacity` is pure CSS and not asserted under jsdom; the button is in the DOM regardless of hover (only visually hidden), so RTL can query and click it directly. Do not write a CSS hover test. Do not add tests that assert on margins/spacing.

---

## Done criteria

Machine + visual. ALL must hold:

- [ ] `git diff --name-only` shows only: `BlockShell.tsx`, `BlockShell.test.tsx`, `PlanDocument.tsx`, `theme/global.css` (all under `src/renderer/src/...`). **No `App.tsx`, no `src/main`/`src/preload`/`src/shared` changes.**
- [ ] `pnpm typecheck` passes.
- [ ] `pnpm test` passes, including the new `BlockShell.test.tsx` and all pre-existing tests.
- [ ] `pnpm build` completes.
- [ ] All manual checks in Step 3 confirmed, especially the spacing check.
- [ ] `docs/plans/README.md` status row updated.

---

## STOP conditions

Stop and report back (do not improvise) if:

- `AskAiPopover` or `PlanDocument`'s `onAskAi` prop is missing — Plan 003 hasn't landed; implement `003-select-to-improve-ai-popup.md` first; do not reinvent the popup here.
- The code at the locations in "Current state" doesn't match the excerpts (the codebase has drifted).
- The spacing reset can't reproduce acceptable rhythm after reasonable adjustment — **STOP and report** rather than piling on CSS hacks. The alternative (a single repositioned overlay button instead of per-block wrappers) is a larger redesign that should be decided deliberately.
- You find yourself needing to edit `App.tsx`, `AskAiPopover.tsx`, or any file under `src/main`/`src/preload`/`src/shared`.

---

## Maintenance notes

- If a future change makes blocks render with more than one root element each (so `serializeBlock` no longer corresponds 1:1 to a `BlockShell`), revisit the wrapper assumption.
- The spacing reset in Step 3 is coupled to the current block class names (`.fork`, `.tasks`, `.vblock`, `.prose`). If a new block kind is added with a new class, add it to the `margin: 0` reset list or it will inherit doubled spacing.
- Selection (`SelectionAsk`) and hover (`BlockShell`) both funnel into the same `onAskAi`/`askAi` path; keep them consistent — a change to the scoped-revise prompt should serve both.
