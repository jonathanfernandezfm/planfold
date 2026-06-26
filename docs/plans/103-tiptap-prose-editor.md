# Plan 103: Live markdown editing in prose blocks — replace the contentEditable+ReactMarkdown+turndown editor with Tiptap

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md` — unless a reviewer dispatched you and told you
> they maintain the index.
>
> **Drift check (run first)**:
> `git diff --stat 1b22dc2..HEAD -- src/renderer/src/components/blocks/ProseEditable.tsx src/renderer/src/components/blocks/ProseEditable.test.tsx src/renderer/src/components/PlanDocument.tsx package.json src/renderer/src/theme/global.css`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED
- **Depends on**: none (self-contained renderer change; prose blocks already render/edit via `ProseEditable`)
- **Category**: feature / tech-debt
- **Planned at**: commit `1b22dc2`, 2026-06-26

## Why this matters

Users edit plan prose in a `contentEditable` div where `ReactMarkdown` renders
the HTML, the browser mutates the DOM while typing, and `turndown` converts the
resulting `innerHTML` back to markdown **only on blur**. Because React only
re-renders after that blur→commit round-trip, nothing transforms as you type:
typing `# T` shows literal `# T` until the field loses focus. There is also no
inline formatting (no bold/italic/list shortcuts, no `Cmd+B`), and the
HTML→markdown round-trip is known-fragile for anything beyond simple headings
and paragraphs. (The 2026-06-25 UI audit explicitly deferred this:
"`ProseEditable` contentEditable fragility … Revisit if block editing
expands." It is now expanding.)

This plan swaps that substrate for **Tiptap** (ProseMirror). Tiptap is itself a
managed `contentEditable`, so the visual/editing surface stays in-place, but it
brings: **markdown shortcuts that fire as you type** (`# `+Space → H1, `## ` →
H2, `* `/`- ` → bullet, `1. ` → ordered, `> ` → blockquote, ```` ``` ```` →
code block, `---` → rule; `**x**`/`__x__` → bold, `*x*`/`_x_` → italic,
`` `x` `` → inline code, `~~x~~` → strike), real undo/redo, correct IME/caret
handling, and a structured document model that serializes back to markdown
without `turndown`'s lossy HTML scraping. It retires the `turndown` dependency
entirely.

**Tables / complex layouts are out of scope for editing** (decided with the
maintainer): GFM tables must still *render and round-trip* inside a prose block
so editing surrounding text doesn't destroy them, but **no table-editing UI**
(no cell toolbar, no add/remove row/col controls) is built. Tables come from AI
generation or paste. See "Out of scope".

## Current state

### The editor being replaced

- `src/renderer/src/components/blocks/ProseEditable.tsx` — the entire component
  (47 lines). It is the **only** producer/consumer of the live-edit surface:
  ```tsx
  // ProseEditable.tsx:4-11  — the turndown instance being removed
  import TurndownService from 'turndown'
  const turndown = new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced'
  })
  // ProseEditable.tsx:22-27  — HTML→md commit on blur (the thing that blocks live transforms)
  const commit = (): void => {
    const el = ref.current
    if (!el) return
    const next = turndown.turndown(el.innerHTML).trim()
    if (next !== markdown.trim()) onEdit(next)
  }
  // ProseEditable.tsx:32-45  — ReactMarkdown rendered INTO a contentEditable
  <Primitive.div ref={ref} className="prose editable-inline" contentEditable
      suppressContentEditableWarning onBlur={commit} onKeyDown={…Escape…}>
    <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
  </Primitive.div>
  ```
- `src/renderer/src/components/blocks/ProseEditable.test.tsx` — 3 tests. The
  second test (`editable.innerHTML = '<h1>Changed</h1>'; fireEvent.blur`) is
  **invalid under Tiptap** (Tiptap owns the DOM) and must be replaced — see the
  Test plan.

### How it is wired (unchanged by this plan)

- `src/renderer/src/components/PlanDocument.tsx:113-118` — renders
  `<ProseEditable markdown={block.markdown} onEdit={proseCallbacks[i]} />`
  when `editable` (default `true`), else the read-only `<Prose>`. The
  `ProseEditable` **public contract is `{ markdown: string; onEdit: (md: string) => void }`** — this plan preserves that exact contract, so
  `PlanDocument.tsx` and the callback in `PlanDocument.tsx:52-56` need **no
  changes**.
- `src/renderer/src/App.tsx` — `onChange` → `scheduleWrite` (400 ms debounced
  coalescing write, `App.tsx:114-134`). Unchanged: persistence stays
  commit-on-blur → `onEdit` → debounced write. The *live transform* happens
  inside the Tiptap view; saving does not need to be per-keystroke.
- The plan-format layer treats prose as an opaque markdown string:
  `serialize.ts:18-19` (`case 'prose': return block.markdown.trim()`),
  `mutations.ts:34-39` (`withProseEdit`). **No changes** — Tiptap's
  `getMarkdown()` produces exactly that string.
- `turndown` is used **only** in `ProseEditable.tsx` (confirmed by repo-wide
  grep — the only other hits are `package.json:40,57` and `pnpm-lock.yaml`).
  `react-markdown` + `remark-gfm` are still used by the **read-only** views
  (`Prose.tsx:2,7`, `CalloutBlock.tsx:2-3,35`) and **must not be removed**.

### The styling contract this plan must preserve (NO new CSS)

`docs/conventions/styling.md` mandates Tailwind utilities and forbids new
`global.css` selectors. Critically, the existing prose styling is the allowed
"rendered-markdown prose styling" fallback — **descendant selectors on rendered
HTML** — so Tiptap's semantic HTML output (h1/h2/p/ul/li/code/…) is styled
identically to ReactMarkdown's with **zero CSS changes**, as long as the
classes land on the right elements. The rules to preserve, in
`src/renderer/src/theme/global.css`:

- `:99-125` — `.prose h1`, `.prose h2`, `.prose p`, `.prose li`, `.prose code`
  (descendant selectors → need `prose` on an **ancestor** of the rendered HTML).
- `:261-267` — `.block-shell > .prose { border-radius; padding; margin }`
  (the prose box needs `prose` as a **direct child** of `.block-shell`).
- `:268-278` — `.editable-inline` transition/hover, `.editable-inline:focus` /
  `:focus-visible { outline: none }` (needs `editable-inline` on the
  **focusable** element, i.e. the Tiptap `.ProseMirror` contentEditable).

The clean way to satisfy all three with no CSS edits is documented in Step 2:
put `prose` on the wrapper `<div>` (direct child of `BlockShell`) and
`editable-inline` on the `.ProseMirror` via `editorProps.attributes.class`. Do
**not** add new selectors to `global.css`.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Install   | `pnpm install`           | exit 0              |
| Typecheck | `pnpm typecheck`         | exit 0, no errors   |
| Tests     | `pnpm test`              | all pass            |
| Lint      | `pnpm lint`              | exit 0              |
| Build     | `pnpm build`             | exit 0              |

Run from the repo root `E:\development\projects\planfold`. Toolchain is **pnpm**
(see `docs/plans/README.md` → "Tooling"). As of `bf9eac6`, 212 tests pass on
`main`.

## Scope

**In scope** (the only files you should modify):
- `package.json` and `pnpm-lock.yaml` — add Tiptap deps; remove `turndown` + `@types/turndown`.
- `src/renderer/src/components/blocks/ProseEditable.tsx` — rewrite on Tiptap (same exported name, same props contract).
- `src/renderer/src/components/blocks/ProseEditable.test.tsx` — replace the DOM-scraping test; add a markdown round-trip test.
- `src/renderer/src/components/blocks/prose-doc.ts` (create) + `prose-doc.test.ts` (create) — the Tiptap extension set + a pure markdown round-trip helper, so the round-trip is testable without a live editor.

**Out of scope** (do NOT touch, even though they look related):
- `src/renderer/src/components/blocks/Prose.tsx` — the **read-only** prose view; stays on `react-markdown`. Do not unify it with the editor in this plan.
- `src/renderer/src/components/blocks/CalloutBlock.tsx` — uses `react-markdown`; unrelated.
- `src/renderer/src/components/StreamingPlanView.tsx` — the streaming/drafting surface; it renders markdown read-only and is not a `ProseEditable` consumer.
- `src/renderer/src/components/PlanDocument.tsx`, `src/renderer/src/App.tsx`, anything in `src/shared/plan-format/` — the prose storage contract (a markdown string) is unchanged.
- `react-markdown` / `remark-gfm` deps — still required by the read-only views.
- **Any table-editing UI** — no cell toolbars, no row/column add-remove, no `/table` command. Tables render and round-trip only (Step 4).
- Any block kind other than `prose`.

## Git workflow

- Branch: `feat/tiptap-prose-editor`.
- Commit per step; conventional-commit prefixes (`feat:`, `test:`, `chore:`,
  `refactor:`) — see `git log --oneline`. Example message:
  `feat(renderer): render prose blocks with Tiptap and live markdown shortcuts`.
- Do NOT push or open a PR unless the operator instructed it. If they did,
  base the PR on `main` and follow the repo's PR conventions (the plans index
  records PR numbers).

## Steps

### Step 1: Add Tiptap, remove turndown

Add the Tiptap runtime. The exact package set depends on the Tiptap major that
is current at install time — verify compatibility via the gates below, not by
guessing versions.

- Runtime deps: `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/pm`, and a
  Tiptap-compatible markdown bridge.
  - **Primary recommendation:** `tiptap-markdown` (the `Markdown` extension;
    `editor.storage.markdown.getMarkdown()` serializes, and markdown-string
    `content` is parsed on init). If `pnpm typecheck` or the Step-3 round-trip
    test fails because `tiptap-markdown` is incompatible with the installed
    Tiptap major, fall back to the markdown package the Tiptap docs recommend
    for that major. **Do not hand-roll a serializer** — see STOP conditions.
- Add the table extension so GFM tables render and round-trip (read-only by
  intent — we just don't build editing affordances): `@tiptap/extension-table`,
  `@tiptap/extension-table-row`, `@tiptap/extension-table-cell`,
  `@tiptap/extension-table-header`.
- Remove now-unused deps: `turndown` and `@types/turndown` (dev). Confirm no
  other import remains first (Step 5 verifies with grep).

**Verify**:
- `pnpm install` → exit 0.
- `pnpm typecheck` → exit 0. (If it fails on the markdown bridge types, that is
  the signal to switch markdown packages — fix before continuing.)

### Step 2: Create the Tiptap extension set (`prose-doc.ts`)

Create `src/renderer/src/components/blocks/prose-doc.ts` exporting:

- `buildProseExtensions()` → the Tiptap extension array: `StarterKit`, the
  `Markdown` extension (from `tiptap-markdown`) configured
  `{ html: false, breaks: false, linkify: false, transformPastedText: false,
  transformCopiedText: false }`, and the four table extensions. Notes:
  - If lists do not render in Step 4 on the installed Tiptap major (Tiptap v3
    moved lists toward a separate package), add `BulletList`, `OrderedList`,
    `ListItem` from `@tiptap/extension-list`. Verify in Step 4.
- `markdownToProse(md: string)` and `proseToMarkdown(editor): string` thin
  wrappers used by both the component and the test, so the round-trip logic has
  exactly one implementation.
- Export the `editorProps` object that puts `editable-inline` on the
  `.ProseMirror`: `{ attributes: { class: 'editable-inline' } }`. (The `prose`
  class goes on the wrapper div in Step 3 — see "styling contract".)

Why split this out: it lets the Test plan exercise the markdown round-trip as a
pure function without driving a live contentEditable inside jsdom (which is
unreliable for input rules / selection).

**Verify**: `pnpm typecheck` → exit 0.

### Step 3: Rewrite `ProseEditable.tsx` on Tiptap

Rewrite the component keeping the **same** export name and props contract
`{ markdown: string; onEdit: (md: string) => void }`. Shape:

```tsx
// Pseudocode — match repo conventions (memo, Primitive from @ui, etc.)
export const ProseEditable = memo(function ProseEditable({ markdown, onEdit }) {
  const onEditRef = useRef(onEdit); onEditRef.current = onEdit   // stable commit fn
  const editor = useEditor({
    extensions: buildProseExtensions(),
    content: markdown,                 // parsed as markdown by the Markdown ext
    editorProps: { attributes: { class: 'editable-inline' } }
  })

  // commit on blur: same guard as today (only fire on real change)
  const commit = useCallback(() => {
    if (!editor) return
    const next = proseToMarkdown(editor).trim()
    if (next !== markdown.trim()) onEditRef.current(next)
  }, [editor, markdown])

  useEffect(() => {
    if (!editor) return
    const onBlur = () => commit()
    editor.on('blur', onBlur)
    return () => { editor.off('blur', onBlur) }
  }, [editor, commit])

  // re-sync when markdown changes externally (AI revision / different block),
  // but never clobber an editor that is currently focused/being edited.
  useEffect(() => {
    if (!editor || editor.isFocused) return
    if (proseToMarkdown(editor).trim() === markdown.trim()) return
    editor.commands.setContent(markdown, false)
  }, [editor, markdown])

  return (
    <Primitive.div className="prose">   {/* direct child of BlockShell → satisfies .block-shell > .prose */}
      <EditorContent editor={editor} />
    </Primitive.div>
  )
})
```

Escape-to-commit (replacing today's `onKeyDown` Escape → `ref.blur()`): add a
tiny Tiptap `Extension` in `prose-doc.ts` whose `addKeyboardShortcuts` maps
`Escape` to `() => { this.editor.commands.blur(); return true }`, and include
it in `buildProseExtensions()`. (`blur` triggers the `blur` event → `commit`.)

Styling-contract check (no CSS changes): with `prose` on the wrapper and
`editable-inline` on `.ProseMirror`, all of `.block-shell > .prose`,
`.prose h1/h2/p/li/code`, and `.editable-inline:hover/:focus` resolve exactly
as today. If the hover highlight feels slightly off (hover now lands on the
inner `.ProseMirror` rather than the padded wrapper), moving `editable-inline`
onto the wrapper too is acceptable and still needs no new CSS — but default to
the split above.

**Verify**:
- `pnpm typecheck` → exit 0.
- `pnpm test` → all pass except the two `ProseEditable.test.tsx` cases you are
  about to replace in the Test plan (delete/replace them in the next step; this
  interim red is allowed only for that file).

### Step 4: Verify shortcut + table behavior (manual + round-trip gate)

The live markdown shortcuts are Tiptap built-ins; do not reimplement them. Confirm they work:

- **Round-trip test (automated, in `prose-doc.test.ts` — see Test plan):** for
  fixtures containing H1/H2, bullet + ordered list, blockquote, fenced code,
  inline `**bold**`/`*italic*`/`` `code` ``/`~~strike~~`, and a GFM pipe table,
  `proseToMarkdown(parse(x))` contains the expected tokens and does not drop
  the table. This is the load-bearing correctness gate.
- **Manual smoke (run once, record results in the PR body):** `pnpm dev`, open
  a plan, click a prose block, and confirm: typing `# `+Space turns the line
  into an H1 as you type; `**hi**` becomes bold; `- ` starts a bullet; `> `
  starts a quote; `Cmd/Ctrl+Z` undoes; Escape blurs and saves; a block
  containing a table renders the table and editing nearby text preserves it.

**Verify**:
- `pnpm test -- prose-doc` → the round-trip test passes (tables included).

### Step 5: Remove `turndown`, confirm no residue

- `pnpm remove turndown @types/turndown`.
- `rg -n "turndown|TurndownService" src/` → **no matches**.
- `rg -n "react-markdown|remarkGfm" src/renderer/src/components/blocks/ProseEditable.tsx` → **no matches** (ProseEditable must no longer import them; the read-only `Prose.tsx` still does, which is correct).

**Verify**: `pnpm typecheck && pnpm lint && pnpm test && pnpm build` → all exit 0.

## Test plan

- **`prose-doc.test.ts` (create)** — pure-function round-trip, the critical
  gate. Cases: (a) `proseToMarkdown(parse('# Title'))` yields an H1; (b) bullet
  + ordered list survive; (c) blockquote survives; (d) fenced code block
  survives; (e) inline bold/italic/code/strike survive; (f) **a GFM pipe table
  survives intact** (header + separator + a row); (g) `setContent` round-trips
  through `getMarkdown` without dropping content. This covers the "tables
  render and round-trip" requirement without needing a live editor.
- **`ProseEditable.test.tsx` (rewrite)** — replace the `innerHTML`+`blur` test
  (invalid under Tiptap). Keep/rewrite to:
  - renders a heading from markdown (`getByRole('heading', { level: 1 })`) —
    Tiptap renders real semantic HTML, so this still works;
  - does not call `onEdit` when content is unchanged on blur.
  - **If Tiptap does not initialize reliably in jsdom** (ProseMirror relies on
    selection/range APIs jsdom partially supports), keep only the
    render-presence assertion here and move *all* behavior assertions into
    `prose-doc.test.ts`. State this choice in the PR. Do not flake-test input
    rules via `fireEvent` key events — that path is unreliable in jsdom; the
    manual smoke in Step 4 covers input rules.
- **Existing tests that must still pass unchanged**: `PlanDocument.test.tsx`
  (the prose-heading assertion at line 23), `App.test.tsx` (prose round-trips
  through serialize/parse). These are the regression net proving the public
  contract is intact.
- Model the file style after the existing co-located block tests
  (`src/renderer/src/components/blocks/Prose.test.tsx`: `vitest` +
  `@testing-library/react`, jsdom env per `CLAUDE.md`).
- Verification: `pnpm test` → all pass, including the new `prose-doc` cases and
  no regressions in `PlanDocument`/`App`.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `pnpm typecheck` exits 0
- [ ] `pnpm lint` exits 0
- [ ] `pnpm build` exits 0
- [ ] `pnpm test` exits 0; new `prose-doc.test.ts` exists and passes (incl. the table round-trip case); `ProseEditable.test.tsx` no longer scrapes `innerHTML`
- [ ] `rg -n "turndown|TurndownService" src/` returns no matches
- [ ] `ProseEditable.tsx` exports the same name with the same `{ markdown; onEdit }` contract (so `PlanDocument.tsx` is **unmodified**)
- [ ] No files outside the in-scope list are modified (`git status`); in particular `PlanDocument.tsx`, `App.tsx`, `Prose.tsx`, everything under `src/shared/`, and `global.css` are untouched
- [ ] Manual smoke (Step 4) recorded in the PR body
- [ ] `docs/plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- The code at the locations in "Current state" doesn't match the excerpts (the
  codebase has drifted since `1b22dc2`).
- **No Tiptap-compatible markdown package round-trips tables and headings**
  after a genuine attempt with both `tiptap-markdown` and the current major's
  documented alternative. Report which packages you tried and what failed — do
  **not** hand-roll a markdown serializer to paper over it (that would
  reintroduce the exact brittleness this plan removes).
- The installed Tiptap major requires structural changes this plan doesn't
  anticipate (e.g. `useEditor`/`EditorContent` import paths moved, or
  StarterKit no longer ships the listed input rules) — report and pause rather
  than guessing new APIs.
- `ProseEditable`'s `{ markdown; onEdit }` contract cannot be preserved without
  editing `PlanDocument.tsx` (it can and must be — that file is out of scope).
- Step 5's `rg` for `turndown` matches anywhere other than where you are
  removing it (means another caller exists that this plan didn't account for).
- A step's verification fails twice after a reasonable fix attempt.

## Maintenance notes

For whoever owns this code after it lands:

- **What a reviewer should scrutinize:** (1) the markdown round-trip is
  lossless for the fixture set, especially tables and nested lists — that is
  the whole point of dropping `turndown`; (2) no new `global.css` selectors
  were added (the `.prose`/`.editable-inline` contract is satisfied by class
  placement alone); (3) `PlanDocument.tsx`/`App.tsx` are genuinely unmodified.
- **Bundle size:** Tiptap + ProseMirror adds ~100–150 KB to the renderer
  bundle; `turndown` (~small) is removed. Accepted trade-off for an Electron
  desktop app — revisit only if renderer startup regresses measurably.
- **Tables are intentionally read-only-ish:** the table extensions are loaded
  purely so GFM tables render and survive edits to surrounding text. Basic
  cell text editing may work incidentally but is **unsupported**. A follow-up
  plan can either (a) make tables strictly non-editable via node-level
  `editable: false`, or (b) build the full grid editor (toolbar, row/col
  controls, Tab navigation). Neither is in scope here.
- **Per-block editor model is retained:** each prose block is its own Tiptap
  instance (matches today's per-block `contentEditable`). If a future plan
  merges prose blocks into one document-spanning editor, this is the seam to
  change — `prose-doc.ts` isolates the extension config for exactly that.
- **Markdown package dependency:** `tiptap-markdown` (or whichever bridge
  shipped) is now load-bearing for save/load. Pin it; a breaking major bump
  there must re-run the `prose-doc` round-trip test before merging.
- **Read-only `Prose.tsx` still uses `react-markdown`** — deliberately not
  unified in this plan. A later plan could render read-only prose via Tiptap
  too (one renderer, editable flag), but that touches `Prose.tsx`,
  `CalloutBlock.tsx`, and `StreamingPlanView` and is its own scope.
