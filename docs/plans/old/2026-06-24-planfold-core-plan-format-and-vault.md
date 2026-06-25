# Planfold Core — Plan-Format Engine + Vault — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the headless, fully-tested core of Planfold — the plan-format engine (parse / serialize / mutate the markdown superset) and the vault file layer (list / read / write `.md` plans) — inside an Electron + React + TypeScript project skeleton.

**Architecture:** Pure-TypeScript core with no UI and no Electron runtime dependency. The plan-format engine treats a plan's raw `.md` text as canonical: `parsePlan` turns raw text into a `PlanDoc` (frontmatter `meta` + ordered `blocks`); `serializePlan` turns a `PlanDoc` back into canonical text; immutable mutation helpers (`withForkSelection`, `withTaskStatus`, `withStatus`) produce new `PlanDoc`s that serialize cleanly. The vault layer is thin Node `fs` code over a folder of `.md` files. Round-trip stability (`parse → serialize → parse` is a fixed point on canonical input) is the central correctness guarantee and is enforced by tests.

**Tech Stack:** Electron, electron-vite, Vite, React, TypeScript, Vitest, @testing-library/react (set up now for later plans), gray-matter (frontmatter). No `remark-directive` — block parsing is a small, deterministic line scanner.

---

## File Structure

Created in this plan:

```
planfold/
  package.json                         # scripts + deps
  electron.vite.config.ts              # electron-vite build config
  vitest.config.ts                     # test runner config
  vitest.setup.ts                      # jest-dom for later component tests
  tsconfig.json / tsconfig.node.json / tsconfig.web.json
  index.html                           # renderer entry (minimal placeholder)
  src/
    main/
      index.ts                         # minimal Electron bootstrap (empty window)
      vault.ts                         # listPlans / readPlan / writePlan
      vault.test.ts
    preload/
      index.ts                         # minimal contextBridge stub
    renderer/
      src/
        main.tsx                       # minimal React mount (placeholder)
        App.tsx                        # "Planfold core ready" placeholder
    shared/
      plan-format/
        types.ts                       # PlanMeta, Block, ForkOption, TaskItem, PlanDoc
        parse.ts                       # parsePlan / parseBlocks
        parse.test.ts
        serialize.ts                   # serializePlan / serializeBlock / serializeBody
        serialize.test.ts
        roundtrip.test.ts              # parse∘serialize∘parse fixed-point
        mutations.ts                   # withForkSelection / withTaskStatus / withStatus
        mutations.test.ts
        index.ts                       # barrel: re-exports the public API
        fixtures/
          canonical-plan.md            # canonical sample used by tests
```

The `src/shared/plan-format` directory is the keystone and has zero dependencies on Electron or React. `src/main/vault.ts` depends only on `plan-format` + Node `fs`.

---

## Task 1: Project skeleton (electron-vite + Vitest)

**Files:**

- Create: `package.json`, `electron.vite.config.ts`, `vitest.config.ts`, `vitest.setup.ts`, `tsconfig.json`, `tsconfig.node.json`, `tsconfig.web.json`, `index.html`, `src/main/index.ts`, `src/preload/index.ts`, `src/renderer/src/main.tsx`, `src/renderer/src/App.tsx`, `.gitignore`

This task establishes the project so later tasks only add focused files. The app boots to an empty window; real UI is a later plan.

- [ ] **Step 1: Create `.gitignore`**

```gitignore
node_modules/
out/
dist/
.DS_Store
*.log
```

- [ ] **Step 2: Create `package.json`**

```json
{
  "name": "planfold",
  "version": "0.0.1",
  "description": "A planner for developers — beautiful, shapeable AI plans.",
  "main": "./out/main/index.js",
  "type": "module",
  "scripts": {
    "dev": "electron-vite dev",
    "build": "electron-vite build",
    "start": "electron-vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit -p tsconfig.web.json && tsc --noEmit -p tsconfig.node.json"
  },
  "dependencies": {
    "gray-matter": "^4.0.3"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^6.4.0",
    "@testing-library/react": "^16.0.0",
    "@types/node": "^20.14.0",
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^4.3.0",
    "electron": "^31.0.0",
    "electron-vite": "^2.3.0",
    "jsdom": "^24.1.0",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "typescript": "^5.5.0",
    "vite": "^5.3.0",
    "vitest": "^2.0.0"
  }
}
```

- [ ] **Step 3: Create the TypeScript configs**

`tsconfig.json`:

```json
{
  "files": [],
  "references": [{ "path": "./tsconfig.node.json" }, { "path": "./tsconfig.web.json" }]
}
```

`tsconfig.node.json`:

```json
{
  "compilerOptions": {
    "composite": true,
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "target": "ES2022",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "noEmit": true,
    "types": ["node"]
  },
  "include": ["src/main/**/*", "src/preload/**/*", "src/shared/**/*", "electron.vite.config.ts"]
}
```

`tsconfig.web.json`:

```json
{
  "compilerOptions": {
    "composite": true,
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "jsx": "react-jsx",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "noEmit": true,
    "types": ["node"]
  },
  "include": ["src/renderer/**/*", "src/shared/**/*"]
}
```

- [ ] **Step 4: Create `electron.vite.config.ts`**

```ts
import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {
    build: { rollupOptions: { input: { index: resolve('src/main/index.ts') } } }
  },
  preload: {
    build: { rollupOptions: { input: { index: resolve('src/preload/index.ts') } } }
  },
  renderer: {
    root: 'src/renderer',
    resolve: { alias: { '@shared': resolve('src/shared') } },
    build: { rollupOptions: { input: { index: resolve('src/renderer/index.html') } } },
    plugins: [react()]
  }
})
```

- [ ] **Step 5: Create `vitest.config.ts` and `vitest.setup.ts`**

`vitest.config.ts`:

```ts
import { resolve } from 'path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@shared': resolve(__dirname, 'src/shared') } },
  test: {
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    environmentMatchGlobs: [['**/*.tsx', 'jsdom']]
  }
})
```

`vitest.setup.ts`:

```ts
import '@testing-library/jest-dom'
```

- [ ] **Step 6: Create the minimal app entry files**

`index.html` (at `src/renderer/index.html`):

```html
<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <title>Planfold</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

`src/renderer/src/main.tsx`:

```tsx
import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'

createRoot(document.getElementById('root')!).render(<App />)
```

`src/renderer/src/App.tsx`:

```tsx
export default function App() {
  return <div style={{ fontFamily: 'system-ui', padding: 24 }}>Planfold core ready.</div>
}
```

`src/main/index.ts`:

```ts
import { app, BrowserWindow } from 'electron'
import { join } from 'path'

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  if (process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
```

`src/preload/index.ts`:

```ts
import { contextBridge } from 'electron'

// Real API is added in a later plan.
contextBridge.exposeInMainWorld('planfold', {})
```

- [ ] **Step 7: Install dependencies**

Run: `npm install`
Expected: dependencies install with no errors; `node_modules/` is created.

- [ ] **Step 8: Add a skeleton smoke test**

Create `src/shared/plan-format/smoke.test.ts`:

```ts
import { describe, it, expect } from 'vitest'

describe('toolchain', () => {
  it('runs vitest', () => {
    expect(1 + 1).toBe(2)
  })
})
```

- [ ] **Step 9: Run the smoke test**

Run: `npm test`
Expected: PASS — 1 test passed.

- [ ] **Step 10: Verify typecheck passes**

Run: `npm run typecheck`
Expected: no type errors.

- [ ] **Step 11: Commit**

```bash
git add -A
git commit -m "chore: scaffold electron-vite + react + vitest skeleton"
```

---

## Task 2: Plan-format types

**Files:**

- Create: `src/shared/plan-format/types.ts`

- [ ] **Step 1: Write the types**

```ts
export interface PlanMeta {
  status: string
  version?: number
  repo?: string
  branch?: string
  sources?: string[]
  [key: string]: unknown
}

export interface ForkOption {
  id: string
  text: string
  selected: boolean
}

export type TaskStatus = 'todo' | 'doing' | 'done'

export interface TaskItem {
  label: string
  status: TaskStatus
}

export type Block =
  | { kind: 'prose'; markdown: string }
  | { kind: 'fork'; question: string; options: ForkOption[]; why?: string }
  | { kind: 'diagram'; diagramKind: string; source: string }
  | { kind: 'tasks'; items: TaskItem[] }

export interface PlanDoc {
  meta: PlanMeta
  blocks: Block[]
}
```

- [ ] **Step 2: Verify it compiles**

Run: `npm run typecheck`
Expected: no type errors.

- [ ] **Step 3: Commit**

```bash
git add src/shared/plan-format/types.ts
git commit -m "feat(plan-format): add core types"
```

---

## Task 3: Parser (`parsePlan` / `parseBlocks`)

**Files:**

- Create: `src/shared/plan-format/parse.ts`
- Test: `src/shared/plan-format/parse.test.ts`

The parser splits a plan's body into ordered blocks with a line scanner: `:::fork{…}`…`:::` → fork, `:::diagram{…}`…`:::` → diagram, a contiguous run of `- [ ]`/`- [x]`/`- [/]` lines → tasks, everything else → prose. Frontmatter is parsed with `gray-matter`.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, it, expect } from 'vitest'
import { parsePlan, parseBlocks } from './parse'

describe('parsePlan frontmatter', () => {
  it('reads status and extra fields, defaulting status to todo', () => {
    const raw = '---\nstatus: doing\nversion: 4\nrepo: a/b\n---\n\n# Title\n'
    const doc = parsePlan(raw)
    expect(doc.meta.status).toBe('doing')
    expect(doc.meta.version).toBe(4)
    expect(doc.meta.repo).toBe('a/b')
  })

  it('defaults status to "todo" when frontmatter is missing', () => {
    const doc = parsePlan('# Title\n\nbody')
    expect(doc.meta.status).toBe('todo')
  })
})

describe('parseBlocks', () => {
  it('captures a prose block', () => {
    const blocks = parseBlocks('# Title\n\nSome prose.')
    expect(blocks).toEqual([{ kind: 'prose', markdown: '# Title\n\nSome prose.' }])
  })

  it('parses a fork with options, selection, and rationale', () => {
    const body = [
      ':::fork{q="Where should auth state live?"}',
      '- option(id=store) Store + selector',
      '- option(id=context, selected) Context + hook',
      '- option(id=url) URL + loader',
      'why: shallow tree, SSR next',
      ':::'
    ].join('\n')
    const blocks = parseBlocks(body)
    expect(blocks).toHaveLength(1)
    expect(blocks[0]).toEqual({
      kind: 'fork',
      question: 'Where should auth state live?',
      why: 'shallow tree, SSR next',
      options: [
        { id: 'store', text: 'Store + selector', selected: false },
        { id: 'context', text: 'Context + hook', selected: true },
        { id: 'url', text: 'URL + loader', selected: false }
      ]
    })
  })

  it('parses a diagram block', () => {
    const body = ':::diagram{kind=flow}\nA -> B -> C\n:::'
    expect(parseBlocks(body)).toEqual([
      { kind: 'diagram', diagramKind: 'flow', source: 'A -> B -> C' }
    ])
  })

  it('parses a contiguous task list with three statuses', () => {
    const body = '- [x] done one\n- [/] doing two\n- [ ] todo three'
    expect(parseBlocks(body)).toEqual([
      {
        kind: 'tasks',
        items: [
          { label: 'done one', status: 'done' },
          { label: 'doing two', status: 'doing' },
          { label: 'todo three', status: 'todo' }
        ]
      }
    ])
  })

  it('keeps prose, fork, and tasks as separate ordered blocks', () => {
    const body = [
      'Intro prose.',
      '',
      ':::fork{q="Q?"}',
      '- option(id=a, selected) A',
      '- option(id=b) B',
      ':::',
      '',
      '- [ ] first step'
    ].join('\n')
    const blocks = parseBlocks(body)
    expect(blocks.map((b) => b.kind)).toEqual(['prose', 'fork', 'tasks'])
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/shared/plan-format/parse.test.ts`
Expected: FAIL — `parse.ts` does not exist / exports not found.

- [ ] **Step 3: Implement `parse.ts`**

```ts
import matter from 'gray-matter'
import type { Block, ForkOption, PlanDoc, PlanMeta, TaskItem, TaskStatus } from './types'

const FORK_OPEN = /^:::fork(?:\{([^}]*)\})?\s*$/
const DIAGRAM_OPEN = /^:::diagram(?:\{([^}]*)\})?\s*$/
const FENCE_CLOSE = /^:::\s*$/
const TASK_LINE = /^- \[( |x|\/)\]\s+(.*)$/
const OPTION_LINE = /^- option\(([^)]*)\)\s*(.*)$/
const WHY_LINE = /^why:\s*(.*)$/

function parseAttrs(s: string | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  if (!s) return out
  const re = /(\w+)\s*=\s*(?:"([^"]*)"|(\S+))/g
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) out[m[1]] = m[2] ?? m[3]
  return out
}

function parseOption(inner: string, text: string): ForkOption {
  let id = ''
  let selected = false
  for (const part of inner.split(',').map((x) => x.trim())) {
    if (part === 'selected') selected = true
    else if (part.startsWith('id=')) id = part.slice(3).trim()
  }
  return { id, text: text.trim(), selected }
}

function taskStatus(marker: string): TaskStatus {
  if (marker === 'x') return 'done'
  if (marker === '/') return 'doing'
  return 'todo'
}

export function parseBlocks(body: string): Block[] {
  const lines = body.split('\n')
  const blocks: Block[] = []
  let prose: string[] = []

  const flushProse = (): void => {
    const text = prose.join('\n').trim()
    if (text) blocks.push({ kind: 'prose', markdown: text })
    prose = []
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const fork = FORK_OPEN.exec(line)
    const diagram = DIAGRAM_OPEN.exec(line)

    if (fork) {
      flushProse()
      const attrs = parseAttrs(fork[1])
      const options: ForkOption[] = []
      let why: string | undefined
      i++
      for (; i < lines.length && !FENCE_CLOSE.test(lines[i]); i++) {
        const opt = OPTION_LINE.exec(lines[i])
        const w = WHY_LINE.exec(lines[i])
        if (opt) options.push(parseOption(opt[1], opt[2]))
        else if (w) why = w[1].trim()
      }
      const block: Extract<Block, { kind: 'fork' }> = {
        kind: 'fork',
        question: attrs.q ?? '',
        options
      }
      if (why !== undefined) block.why = why
      blocks.push(block)
    } else if (diagram) {
      flushProse()
      const attrs = parseAttrs(diagram[1])
      const src: string[] = []
      i++
      for (; i < lines.length && !FENCE_CLOSE.test(lines[i]); i++) src.push(lines[i])
      blocks.push({
        kind: 'diagram',
        diagramKind: attrs.kind ?? 'flow',
        source: src.join('\n').trim()
      })
    } else if (TASK_LINE.test(line)) {
      flushProse()
      const items: TaskItem[] = []
      for (; i < lines.length; i++) {
        const t = TASK_LINE.exec(lines[i])
        if (!t) {
          i--
          break
        }
        items.push({ label: t[2].trim(), status: taskStatus(t[1]) })
      }
      blocks.push({ kind: 'tasks', items })
    } else {
      prose.push(line)
    }
  }
  flushProse()
  return blocks
}

function normalizeMeta(data: Record<string, unknown>): PlanMeta {
  const status = typeof data.status === 'string' ? data.status : 'todo'
  return { ...data, status }
}

export function parsePlan(raw: string): PlanDoc {
  const { data, content } = matter(raw)
  const body = content.trim()
  return { meta: normalizeMeta(data as Record<string, unknown>), blocks: parseBlocks(body) }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/shared/plan-format/parse.test.ts`
Expected: PASS — all parse tests green.

- [ ] **Step 5: Commit**

```bash
git add src/shared/plan-format/parse.ts src/shared/plan-format/parse.test.ts
git commit -m "feat(plan-format): add parser"
```

---

## Task 4: Serializer (`serializePlan` / `serializeBlock` / `serializeBody`)

**Files:**

- Create: `src/shared/plan-format/serialize.ts`
- Test: `src/shared/plan-format/serialize.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, it, expect } from 'vitest'
import { serializeBlock, serializeBody, serializePlan } from './serialize'
import type { Block, PlanDoc } from './types'

describe('serializeBlock', () => {
  it('serializes a fork in canonical form', () => {
    const block: Block = {
      kind: 'fork',
      question: 'Where should auth state live?',
      why: 'shallow tree, SSR next',
      options: [
        { id: 'store', text: 'Store + selector', selected: false },
        { id: 'context', text: 'Context + hook', selected: true }
      ]
    }
    expect(serializeBlock(block)).toBe(
      [
        ':::fork{q="Where should auth state live?"}',
        '- option(id=store) Store + selector',
        '- option(id=context, selected) Context + hook',
        'why: shallow tree, SSR next',
        ':::'
      ].join('\n')
    )
  })

  it('serializes a task list with three statuses', () => {
    const block: Block = {
      kind: 'tasks',
      items: [
        { label: 'done one', status: 'done' },
        { label: 'doing two', status: 'doing' },
        { label: 'todo three', status: 'todo' }
      ]
    }
    expect(serializeBlock(block)).toBe('- [x] done one\n- [/] doing two\n- [ ] todo three')
  })

  it('serializes a diagram', () => {
    const block: Block = { kind: 'diagram', diagramKind: 'flow', source: 'A -> B' }
    expect(serializeBlock(block)).toBe(':::diagram{kind=flow}\nA -> B\n:::')
  })
})

describe('serializeBody', () => {
  it('joins blocks with a blank line', () => {
    const blocks: Block[] = [
      { kind: 'prose', markdown: '# Title' },
      { kind: 'tasks', items: [{ label: 'one', status: 'todo' }] }
    ]
    expect(serializeBody(blocks)).toBe('# Title\n\n- [ ] one\n')
  })
})

describe('serializePlan', () => {
  it('emits frontmatter + body', () => {
    const doc: PlanDoc = {
      meta: { status: 'doing' },
      blocks: [{ kind: 'prose', markdown: '# Title' }]
    }
    const out = serializePlan(doc)
    expect(out).toContain('status: doing')
    expect(out.trimStart().startsWith('---')).toBe(true)
    expect(out).toContain('# Title')
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/shared/plan-format/serialize.test.ts`
Expected: FAIL — `serialize.ts` not found.

- [ ] **Step 3: Implement `serialize.ts`**

```ts
import matter from 'gray-matter'
import type { Block, PlanDoc } from './types'

export function serializeBlock(block: Block): string {
  switch (block.kind) {
    case 'prose':
      return block.markdown.trim()
    case 'fork': {
      const head = block.question ? `:::fork{q="${block.question}"}` : ':::fork'
      const options = block.options.map((o) =>
        `- option(id=${o.id}${o.selected ? ', selected' : ''}) ${o.text}`.trimEnd()
      )
      const why = block.why ? [`why: ${block.why}`] : []
      return [head, ...options, ...why, ':::'].join('\n')
    }
    case 'diagram':
      return [`:::diagram{kind=${block.diagramKind}}`, block.source, ':::'].join('\n')
    case 'tasks':
      return block.items
        .map((it) => {
          const box = it.status === 'done' ? 'x' : it.status === 'doing' ? '/' : ' '
          return `- [${box}] ${it.label}`
        })
        .join('\n')
  }
}

export function serializeBody(blocks: Block[]): string {
  return blocks.map(serializeBlock).join('\n\n').trim() + '\n'
}

export function serializePlan(doc: PlanDoc): string {
  return matter.stringify(serializeBody(doc.blocks), doc.meta)
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/shared/plan-format/serialize.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/shared/plan-format/serialize.ts src/shared/plan-format/serialize.test.ts
git commit -m "feat(plan-format): add serializer"
```

---

## Task 5: Round-trip fixed-point test + fixture

**Files:**

- Create: `src/shared/plan-format/fixtures/canonical-plan.md`
- Test: `src/shared/plan-format/roundtrip.test.ts`

This locks the central guarantee: parsing canonical text, serializing it, and parsing again yields identical `meta` and `blocks`.

- [ ] **Step 1: Create the canonical fixture**

`src/shared/plan-format/fixtures/canonical-plan.md`:

```markdown
---
status: doing
version: 4
repo: valannia/portal
branch: feat/auth-context
---

# Migrate auth state to React Context

Auth state is threaded through props and a singleton today.

:::fork{q="Where should auth state live?"}

- option(id=store) Store + selector
- option(id=context, selected) Context + hook
- option(id=url) URL + loader
  why: shallow tree, SSR next
  :::

:::diagram{kind=flow}
Router root -> AuthProvider\* -> useAuth() -> Components
:::

- [x] Add AuthProvider + typed context
- [/] Write useAuth() + shim
- [ ] Migrate call-sites, delete singleton
```

- [ ] **Step 2: Write the failing test**

```ts
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { parsePlan } from './parse'
import { serializePlan } from './serialize'

const fixture = readFileSync(join(__dirname, 'fixtures/canonical-plan.md'), 'utf8')

describe('round-trip', () => {
  it('parse → serialize → parse is a fixed point on canonical input', () => {
    const once = parsePlan(fixture)
    const reparsed = parsePlan(serializePlan(once))
    expect(reparsed.blocks).toEqual(once.blocks)
    expect(reparsed.meta).toEqual(once.meta)
  })

  it('preserves block order and kinds', () => {
    const doc = parsePlan(fixture)
    expect(doc.blocks.map((b) => b.kind)).toEqual(['prose', 'fork', 'diagram', 'tasks'])
  })
})
```

- [ ] **Step 3: Run the test to verify it fails (or passes)**

Run: `npx vitest run src/shared/plan-format/roundtrip.test.ts`
Expected: PASS if parser/serializer are aligned. If FAIL, the diff reveals a non-canonical mismatch — fix `serialize.ts`/`parse.ts` until it passes. Do not change the fixture to force a pass unless the fixture itself is non-canonical.

- [ ] **Step 4: Commit**

```bash
git add src/shared/plan-format/fixtures/canonical-plan.md src/shared/plan-format/roundtrip.test.ts
git commit -m "test(plan-format): lock round-trip fixed point"
```

---

## Task 6: Mutations (`withForkSelection` / `withTaskStatus` / `withStatus`)

**Files:**

- Create: `src/shared/plan-format/mutations.ts`
- Test: `src/shared/plan-format/mutations.test.ts`

Immutable helpers: they return a new `PlanDoc` without mutating the input, so the renderer can serialize-and-write the result.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, it, expect } from 'vitest'
import { withForkSelection, withTaskStatus, withStatus } from './mutations'
import type { PlanDoc } from './types'

function sampleDoc(): PlanDoc {
  return {
    meta: { status: 'todo' },
    blocks: [
      { kind: 'prose', markdown: '# Title' },
      {
        kind: 'fork',
        question: 'Q?',
        options: [
          { id: 'a', text: 'A', selected: true },
          { id: 'b', text: 'B', selected: false }
        ]
      },
      {
        kind: 'tasks',
        items: [
          { label: 'one', status: 'todo' },
          { label: 'two', status: 'todo' }
        ]
      }
    ]
  }
}

describe('withForkSelection', () => {
  it('selects exactly one option and clears the rest', () => {
    const next = withForkSelection(sampleDoc(), 1, 'b')
    const fork = next.blocks[1]
    if (fork.kind !== 'fork') throw new Error('expected fork')
    expect(fork.options.map((o) => o.selected)).toEqual([false, true])
  })

  it('does not mutate the input document', () => {
    const doc = sampleDoc()
    withForkSelection(doc, 1, 'b')
    const fork = doc.blocks[1]
    if (fork.kind !== 'fork') throw new Error('expected fork')
    expect(fork.options[0].selected).toBe(true)
  })

  it('ignores a non-fork target index', () => {
    const next = withForkSelection(sampleDoc(), 0, 'b')
    expect(next.blocks[0]).toEqual({ kind: 'prose', markdown: '# Title' })
  })
})

describe('withTaskStatus', () => {
  it('updates a single task item status', () => {
    const next = withTaskStatus(sampleDoc(), 2, 1, 'done')
    const tasks = next.blocks[2]
    if (tasks.kind !== 'tasks') throw new Error('expected tasks')
    expect(tasks.items.map((t) => t.status)).toEqual(['todo', 'done'])
  })
})

describe('withStatus', () => {
  it('sets the plan status in meta', () => {
    expect(withStatus(sampleDoc(), 'doing').meta.status).toBe('doing')
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/shared/plan-format/mutations.test.ts`
Expected: FAIL — `mutations.ts` not found.

- [ ] **Step 3: Implement `mutations.ts`**

```ts
import type { PlanDoc, TaskStatus } from './types'

export function withForkSelection(doc: PlanDoc, blockIndex: number, optionId: string): PlanDoc {
  const blocks = doc.blocks.map((block, i) => {
    if (i !== blockIndex || block.kind !== 'fork') return block
    return {
      ...block,
      options: block.options.map((o) => ({ ...o, selected: o.id === optionId }))
    }
  })
  return { ...doc, blocks }
}

export function withTaskStatus(
  doc: PlanDoc,
  blockIndex: number,
  itemIndex: number,
  status: TaskStatus
): PlanDoc {
  const blocks = doc.blocks.map((block, i) => {
    if (i !== blockIndex || block.kind !== 'tasks') return block
    return {
      ...block,
      items: block.items.map((it, j) => (j === itemIndex ? { ...it, status } : it))
    }
  })
  return { ...doc, blocks }
}

export function withStatus(doc: PlanDoc, status: string): PlanDoc {
  return { ...doc, meta: { ...doc.meta, status } }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/shared/plan-format/mutations.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/shared/plan-format/mutations.ts src/shared/plan-format/mutations.test.ts
git commit -m "feat(plan-format): add immutable mutations"
```

---

## Task 7: Public barrel for the engine

**Files:**

- Create: `src/shared/plan-format/index.ts`

- [ ] **Step 1: Write the barrel**

```ts
export * from './types'
export { parsePlan, parseBlocks } from './parse'
export { serializePlan, serializeBlock, serializeBody } from './serialize'
export { withForkSelection, withTaskStatus, withStatus } from './mutations'
```

- [ ] **Step 2: Verify typecheck + full test run**

Run: `npm run typecheck && npm test`
Expected: no type errors; all plan-format tests pass.

- [ ] **Step 3: Commit**

```bash
git add src/shared/plan-format/index.ts
git commit -m "feat(plan-format): add public barrel"
```

---

## Task 8: Vault layer (`listPlans` / `readPlan` / `writePlan`)

**Files:**

- Create: `src/main/vault.ts`
- Test: `src/main/vault.test.ts`

The vault is a folder of `.md` files. `listPlans` walks it (ignoring dot-dirs/files), parses each file's frontmatter + first H1 for a title, and returns flat entries with a top-level `folder` for grouping.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { listPlans, readPlan, writePlan } from './vault'

let dir: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'planfold-vault-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('listPlans', () => {
  it('lists .md files with title, status, and top-level folder', async () => {
    mkdirSync(join(dir, 'Portal'))
    writeFileSync(
      join(dir, 'Portal', 'auth.md'),
      '---\nstatus: doing\n---\n\n# Auth to Context\n\nbody'
    )
    writeFileSync(join(dir, 'loose.md'), '# Loose Plan\n\nno frontmatter')

    const entries = await listPlans(dir)
    const byTitle = Object.fromEntries(entries.map((e) => [e.title, e]))

    expect(entries).toHaveLength(2)
    expect(byTitle['Auth to Context'].status).toBe('doing')
    expect(byTitle['Auth to Context'].folder).toBe('Portal')
    expect(byTitle['Auth to Context'].relPath).toBe('Portal/auth.md')
    expect(byTitle['Loose Plan'].status).toBe('todo')
    expect(byTitle['Loose Plan'].folder).toBe('')
  })

  it('falls back to the filename when there is no H1', async () => {
    writeFileSync(join(dir, 'no-title.md'), '---\nstatus: todo\n---\n\njust prose')
    const entries = await listPlans(dir)
    expect(entries[0].title).toBe('no-title')
  })

  it('ignores dotfiles and dot-directories', async () => {
    mkdirSync(join(dir, '.git'))
    writeFileSync(join(dir, '.git', 'config.md'), '# Should be ignored')
    writeFileSync(join(dir, 'real.md'), '# Real')
    const entries = await listPlans(dir)
    expect(entries.map((e) => e.title)).toEqual(['Real'])
  })
})

describe('readPlan / writePlan', () => {
  it('round-trips file content', async () => {
    const p = join(dir, 'x.md')
    await writePlan(p, '# Hello\n')
    expect(await readPlan(p)).toBe('# Hello\n')
    expect(readFileSync(p, 'utf8')).toBe('# Hello\n')
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/main/vault.test.ts`
Expected: FAIL — `vault.ts` not found.

- [ ] **Step 3: Implement `vault.ts`**

```ts
import { promises as fs } from 'fs'
import { basename, join, relative, sep } from 'path'
import { parsePlan } from '../shared/plan-format/parse'
import type { Block } from '../shared/plan-format/types'

export interface VaultEntry {
  path: string
  relPath: string
  folder: string
  title: string
  status: string
}

async function walk(dir: string, out: string[]): Promise<void> {
  const entries = await fs.readdir(dir, { withFileTypes: true })
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) await walk(full, out)
    else if (entry.name.endsWith('.md')) out.push(full)
  }
}

function titleOf(blocks: Block[], filePath: string): string {
  for (const block of blocks) {
    if (block.kind === 'prose') {
      const m = /^#\s+(.+)$/m.exec(block.markdown)
      if (m) return m[1].trim()
    }
  }
  return basename(filePath).replace(/\.md$/, '')
}

export async function listPlans(vaultDir: string): Promise<VaultEntry[]> {
  const files: string[] = []
  await walk(vaultDir, files)
  const entries: VaultEntry[] = []
  for (const file of files) {
    const raw = await fs.readFile(file, 'utf8')
    const { meta, blocks } = parsePlan(raw)
    const relPath = relative(vaultDir, file).split(sep).join('/')
    const folder = relPath.includes('/') ? relPath.split('/')[0] : ''
    entries.push({ path: file, relPath, folder, title: titleOf(blocks, file), status: meta.status })
  }
  return entries.sort((a, b) => a.relPath.localeCompare(b.relPath))
}

export async function readPlan(path: string): Promise<string> {
  return fs.readFile(path, 'utf8')
}

export async function writePlan(path: string, raw: string): Promise<void> {
  await fs.writeFile(path, raw, 'utf8')
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/main/vault.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/main/vault.ts src/main/vault.test.ts
git commit -m "feat(vault): add list/read/write over a folder of plans"
```

---

## Task 9: Final verification

**Files:** none (verification only)

- [ ] **Step 1: Run the entire test suite**

Run: `npm test`
Expected: PASS — parse, serialize, round-trip, mutations, vault, and smoke suites all green.

- [ ] **Step 2: Run the typecheck**

Run: `npm run typecheck`
Expected: no type errors.

- [ ] **Step 3: Remove the temporary smoke test**

Delete `src/shared/plan-format/smoke.test.ts` (the toolchain is now proven by real tests).

Run: `npm test`
Expected: PASS without the smoke test.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore: drop toolchain smoke test; core engine + vault complete"
```

---

## Self-Review

**Spec coverage (against §5 plan format and §4 domain model):**

- Frontmatter `status`/`version`/`repo`/`branch`/`sources` → `PlanMeta` + parser (Tasks 2–3). ✓
- `:::fork` with options/selection/`why` → parsed, serialized, round-tripped, mutable (Tasks 3–6). ✓
- `:::diagram` block → parsed/serialized/round-tripped (Tasks 3–5). ✓
- Task status `todo`/`doing`/`done` incl. non-standard `[/]` → parsed/serialized/mutable (Tasks 3–6). ✓
- Status readable+writable → `withStatus` + vault write (Tasks 6, 8). ✓
- Vault as a folder of `.md`; list/read/write → Task 8. ✓
- Round-trip stability guarantee (§6 “canonical”) → Task 5. ✓

**Deferred to later plans (intentionally, per spec §10 milestones):** Electron IPC/preload wiring, the renderer UI (VaultTree, PlanDocument, blocks), git-backed versioning, file watching, the streaming tolerant parser, and the Agent Runner. None are in scope for the core.

**Placeholder scan:** No TBD/TODO; every code step contains complete, runnable code; every referenced symbol (`PlanDoc`, `Block`, `parsePlan`, `serializePlan`, `with*`, `listPlans`) is defined in an earlier task. ✓

**Type consistency:** `Block` discriminants (`prose`/`fork`/`diagram`/`tasks`), `TaskStatus` (`todo`/`doing`/`done`), and signatures (`withForkSelection(doc, blockIndex, optionId)`, `withTaskStatus(doc, blockIndex, itemIndex, status)`, `withStatus(doc, status)`) are used identically across Tasks 2–8. ✓
