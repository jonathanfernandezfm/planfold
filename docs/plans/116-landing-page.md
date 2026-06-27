# Plan 116: Build the Planfold marketing landing page (standalone Vite site)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 4d6edbc..HEAD -- landing/`
> This plan creates an entirely new top-level `landing/` directory that does
> not exist at the planned-at commit. If `landing/` already exists with
> content, STOP and report — someone has started this work; reconcile before
> proceeding.

## Status

- **Priority**: P2
- **Effort**: L
- **Risk**: LOW (new isolated directory; nothing in the existing app is touched)
- **Depends on**: none
- **Category**: direction
- **Planned at**: commit `4d6edbc`, 2026-06-27

## Why this matters

Planfold has a clear, sharp story — **the developer's job has flipped from
writing code to reviewing the plans an AI executes** — but there is nowhere
to tell it. This plan builds a single-page marketing site that names the four
pain points the product removes (generating plans for features and bugfixes,
managing them, reviewing them, getting them ready to hand to an AI) and
showcases the app. It is a **standalone Vite + React + TypeScript + Tailwind v4
project under `landing/`**, completely decoupled from the Electron app: it has
its own `package.json`, its own build, and deploys to any static host. Nothing
in `src/` changes, so there is zero risk to the shipping app.

The design is intentional and brand-derived (see "Design system" below): warm
paper, ink, the indigo accent, and the product's own To-do / Doing / Done
status triad as the recurring visual motif, with a dark "workshop" hero. The
goal is an awwwards-grade, editorial, *unmistakably-Planfold* page — not a
generic SaaS template.

## Current state

There is **no** landing page and **no** `landing/` directory today. The
existing app is an Electron desktop app under `src/`; this plan does not touch
it. You are creating a new project from scratch.

What you must reuse from the app so the marketing site is **on-brand** (these
are facts to copy into the new project's design tokens — you do NOT import from
`src/`):

- **Brand palette** — from `src/renderer/src/theme/global.css` (`:root`):
  - `--paper: #fcfbf9` · `--ink: #1e1b17` · `--ink-soft: #6b655c`
  - `--line: #eae6de` · `--card: #ffffff` · `--code-bg: #f4f2ed`
  - `--accent: #5b53e0` (indigo) · `--accent-soft: #eeedfb` · `--accent-deep: #2c2895`
  - **Status triad** (the product's signature): `--todo: #9a948a` (grey),
    `--doing: #e9a23b` (amber), `--done: #4ca06a` (green) · `--danger: #a23b3b`
- **Brand body font**: Hanken Grotesk (the app's UI font). Reuse it for body/UI
  text so the page feels like the app.
- **Product facts** (for accurate copy — from `README.md` and
  `src/renderer/src/models.ts`):
  - Tagline: "A planner for developers — beautiful, shapeable AI plans."
  - Runs locally; spawns the model CLI/API in the user's own environment — code
    never leaves the machine.
  - Models: **Claude** (Opus 4.8, Sonnet 4.6, Haiku 4.5) and **Codex**
    (GPT-5.5, GPT-5.4, GPT-5.4 Mini), each over **CLI or API**.
  - Plans are made of **shapeable blocks**: prose, acceptance criteria, open
    questions, code diffs, decision matrices, sequence diagrams, callouts, file
    refs, fork/branch blocks. (These are real block kinds in the app — see plan
    071.)
  - Plan lifecycle statuses: **To do → Doing → Done**.
  - Stage: early, `v0.0.1` — "Get early access" is the honest CTA, not
    "Download now".

**Do not invent product claims beyond the facts above.** If you feel a section
needs a claim not supported here, use the provided copy verbatim instead.

## Commands you will need

Run from the **repo root** `E:\development\projects\planfold` unless noted. The
`-C landing` flag runs pnpm inside the new project.

| Purpose   | Command                        | Expected on success           |
|-----------|--------------------------------|-------------------------------|
| Install   | `pnpm -C landing install`      | exit 0, `landing/node_modules`|
| Dev       | `pnpm -C landing dev`          | Vite dev server on localhost  |
| Typecheck | `pnpm -C landing typecheck`    | exit 0, no errors             |
| Build     | `pnpm -C landing build`        | exit 0, `landing/dist/` written|
| Preview   | `pnpm -C landing preview`      | serves `landing/dist`         |

The root project uses **pnpm** (see `docs/plans/README.md` → Tooling). Use pnpm
here too. Node 20+ is required (matches the app).

## Suggested executor toolkit

- This is a frontend-design task. If a `frontend-design` skill is available in
  your environment, invoke it for aesthetic guidance — but this plan already
  specifies the full design; follow it.
- All animation is **CSS + IntersectionObserver only**. Do **not** add
  `framer-motion` / `motion`, GSAP, or any animation/UI dependency. The only
  runtime deps are `react` and `react-dom`. Keep it that way (it's a Done
  criterion).

## Scope

**In scope** (everything is new; create the whole `landing/` tree):

- `landing/package.json`, `landing/vite.config.ts`, `landing/tsconfig.json`,
  `landing/index.html`, `landing/.gitignore`, `landing/README.md`
- `landing/src/main.tsx`, `landing/src/App.tsx`, `landing/src/index.css`
- `landing/src/hooks/useReveal.ts`
- `landing/src/components/*.tsx` (the components listed in Step 5–11)

**Out of scope** (do NOT touch):

- Anything under `src/` (the Electron app), the root `package.json`,
  `electron.vite.config.ts`, `tsconfig.*.json`, `pnpm-lock.yaml`, or any other
  existing file. This plan adds files under `landing/` and **one** status-row
  edit to `docs/plans/README.md` — nothing else.
- Do not wire the landing build into the Electron build or root scripts.
- Do not add a CI workflow for the landing site (a follow-up; see Maintenance).

## Git workflow

- Branch: `advisor/116-landing-page` (matches the repo convention in
  `CLAUDE.md`).
- Worktree: `.claude/worktrees/advisor/116-landing-page` (gitignored location).
- Commit per logical step (conventional commits, e.g.
  `feat(landing): scaffold Vite project`, `feat(landing): hero section`).
- Push the branch and open a PR with `gh` (the repo's default — see
  `docs/plans/README.md` history). Do not merge.

## Design system (read before writing any component)

**Aesthetic direction — "The Drafting Table."** Editorial, warm, and
technical: warm paper like a plan document, ink for text, a single indigo
accent used sparingly, and the To-do/Doing/Done status triad as the recurring
device (grey → amber → green maps onto the page's four-pillar narrative). One
dark "workshop at night" hero and final CTA bracket the warm paper body. The
hero background is a CSS blueprint grid + a slowly-drifting indigo gradient-mesh
glow + a subtle grain overlay — **no WebGL, no canvas** (a WebGL shader is a
deferred enhancement; see Maintenance).

**Typography** (loaded from Google Fonts in `index.html`):

- **Display** (headlines, wordmark): **Instrument Serif** — a high-contrast
  editorial serif. Large sizes, tight leading; use its *italic* for the
  emphasized clause in a headline. This is the page's memorable signature.
- **Body / UI**: **Hanken Grotesk** (brand continuity with the app).
- **Mono** (eyebrows, status pills, code, labels): **JetBrains Mono**, uppercase
  with wide tracking for eyebrows.

Do **not** use Inter, Roboto, Arial, system-ui as display/body, or any
purple-on-white gradient cliché. The accent is indigo but used as a restrained
sharp accent on warm paper — not a hero gradient wash.

**Motion**: one orchestrated page-load in the hero (staggered children via
`animation-delay`), and scroll-triggered `reveal-up` on every section via
`IntersectionObserver`. A single horizontal marquee in the "shift" strip.
Subtle hover lifts on cards. **Everything must be disabled under
`prefers-reduced-motion: reduce`** (handled globally in `index.css`).

## Steps

### Step 1: Scaffold the project files

Create these files exactly.

`landing/package.json`:

```json
{
  "name": "planfold-landing",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "@tailwindcss/vite": "^4.3.1",
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^4.3.0",
    "tailwindcss": "^4.3.1",
    "typescript": "^5.5.0",
    "vite": "^5.3.0"
  }
}
```

`landing/vite.config.ts`:

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// If deploying to a project subpath (e.g. GitHub Pages /<repo>/), set `base`.
// Default '/' is correct for Vercel/Netlify/root domains.
export default defineConfig({
  plugins: [react(), tailwindcss()]
})
```

`landing/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true,
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "resolveJsonModule": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "types": ["vite/client"]
  },
  "include": ["src", "vite.config.ts"]
}
```

`landing/.gitignore`:

```
node_modules
dist
*.local
.DS_Store
```

`landing/index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Planfold — You review the plan. AI writes the code.</title>
    <meta
      name="description"
      content="Planfold turns a one-line ask into a structured, shapeable plan for features and bugfixes — generate it, shape every block, review it, then hand it to Claude or Codex to execute. A planner for developers."
    />
    <meta name="theme-color" content="#14110d" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Hanken+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap"
      rel="stylesheet"
    />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

`landing/README.md` (one short paragraph): explain this is the standalone
Planfold marketing site, how to run (`pnpm install && pnpm dev`), and that it is
decoupled from the Electron app.

**Verify**: `pnpm -C landing install` → exit 0; `landing/node_modules` exists.

### Step 2: Design tokens, base styles, keyframes (`landing/src/index.css`)

Tailwind v4 — tokens go in `@theme`, custom animation classes in plain CSS.

```css
@import 'tailwindcss';

@theme {
  /* Brand palette (from the app's global.css) */
  --color-paper: #fcfbf9;
  --color-ink: #1e1b17;
  --color-ink-soft: #6b655c;
  --color-line: #eae6de;
  --color-card: #ffffff;
  --color-code: #f4f2ed;

  --color-accent: #5b53e0;
  --color-accent-soft: #eeedfb;
  --color-accent-deep: #2c2895;

  /* Product status triad — the recurring motif */
  --color-todo: #9a948a;
  --color-doing: #e9a23b;
  --color-done: #4ca06a;
  --color-danger: #a23b3b;

  /* Dark "workshop" surfaces (hero + final CTA) */
  --color-night: #14110d;
  --color-night-soft: #1f1a14;
  --color-night-line: #2e2820;
  --color-night-ink: #f4f1ea;
  --color-night-ink-soft: #a8a093;

  /* Fonts */
  --font-display: 'Instrument Serif', Georgia, 'Times New Roman', serif;
  --font-sans: 'Hanken Grotesk', system-ui, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, monospace;
}

@layer base {
  html {
    scroll-behavior: smooth;
  }
  body {
    background-color: var(--color-paper);
    color: var(--color-ink);
    font-family: var(--font-sans);
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
  }
  ::selection {
    background: var(--color-accent);
    color: #fff;
  }
}

/* ---- Animation ---- */
@keyframes reveal-up {
  from {
    opacity: 0;
    transform: translateY(28px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes drift {
  0%, 100% {
    transform: translate3d(0, 0, 0) scale(1);
  }
  50% {
    transform: translate3d(4%, -3%, 0) scale(1.12);
  }
}
@keyframes marquee {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(-50%);
  }
}
@keyframes blink {
  0%, 49% {
    opacity: 1;
  }
  50%, 100% {
    opacity: 0;
  }
}

/* Scroll-reveal: start hidden, animate in when .is-visible is added by JS */
.reveal {
  opacity: 0;
  will-change: transform, opacity;
}
.reveal.is-visible {
  animation: reveal-up 0.75s cubic-bezier(0.2, 0.7, 0.2, 1) forwards;
}

.drift {
  animation: drift 22s ease-in-out infinite;
}
.marquee-track {
  animation: marquee 38s linear infinite;
}
.caret::after {
  content: '';
  display: inline-block;
  width: 0.5ch;
  height: 1.05em;
  margin-left: 1px;
  background: currentColor;
  vertical-align: -0.15em;
  animation: blink 1.1s steps(1) infinite;
}

/* Blueprint grid + grain helpers used by the dark sections */
.blueprint-grid {
  background-image:
    linear-gradient(to right, rgba(255, 255, 255, 0.04) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(255, 255, 255, 0.04) 1px, transparent 1px);
  background-size: 44px 44px;
}
.grain {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E");
}

@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto;
  }
  .reveal,
  .reveal.is-visible {
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
  }
  .drift,
  .marquee-track,
  .caret::after {
    animation: none !important;
  }
}
```

**Verify**: file saved; `pnpm -C landing build` will exercise it after Step 4.

### Step 3: Reveal hook (`landing/src/hooks/useReveal.ts`)

```ts
import { useEffect, useRef } from 'react'

/**
 * Adds the `is-visible` class when the element scrolls into view, triggering
 * the CSS `reveal-up` animation. Optional delay staggers grouped children.
 */
export function useReveal<T extends HTMLElement = HTMLDivElement>(delayMs = 0) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            if (delayMs) el.style.animationDelay = `${delayMs}ms`
            el.classList.add('is-visible')
            io.unobserve(el)
          }
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -8% 0px' }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [delayMs])
  return ref
}
```

### Step 4: Entry point + App shell + shared primitives

`landing/src/main.tsx`:

```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
```

`landing/src/App.tsx` — composition root. Import every section component and
render them in order. Until later steps create them, stub the imports you have
not built yet by commenting them out, OR build top-to-bottom and uncomment as
you go. Final form:

```tsx
import { Nav } from './components/Nav'
import { Hero } from './components/Hero'
import { ShiftStrip } from './components/ShiftStrip'
import { Pillars } from './components/Pillars'
import { BlockBento } from './components/BlockBento'
import { HowItWorks } from './components/HowItWorks'
import { Models } from './components/Models'
import { Faq } from './components/Faq'
import { FinalCta } from './components/FinalCta'
import { Footer } from './components/Footer'

export function App() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
        <ShiftStrip />
        <Pillars />
        <BlockBento />
        <HowItWorks />
        <Models />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </>
  )
}
```

Create three shared primitives now. Put them in
`landing/src/components/primitives.tsx`:

```tsx
import type { ReactNode } from 'react'
import { useReveal } from '../hooks/useReveal'

export function Reveal({
  children,
  delay = 0,
  className = ''
}: {
  children: ReactNode
  delay?: number
  className?: string
}) {
  const ref = useReveal<HTMLDivElement>(delay)
  return (
    <div ref={ref} className={`reveal ${className}`}>
      {children}
    </div>
  )
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <span className="font-mono text-xs uppercase tracking-[0.22em] text-accent">
      {children}
    </span>
  )
}

type Status = 'todo' | 'doing' | 'done'
const PILL: Record<Status, string> = {
  todo: 'text-todo border-todo/40 bg-todo/10',
  doing: 'text-doing border-doing/40 bg-doing/10',
  done: 'text-done border-done/40 bg-done/10'
}
export function StatusPill({
  status,
  children
}: {
  status: Status
  children: ReactNode
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[0.7rem] uppercase tracking-wider ${PILL[status]}`}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  )
}
```

**Verify after Steps 5–11 add the components** — until then App won't compile
because the imports are missing. Build to a green state incrementally: comment
out not-yet-created imports/usages in `App.tsx`, and after each component step
run `pnpm -C landing build`. By the end, all imports are uncommented and
`pnpm -C landing build` exits 0.

### Step 5: `Nav` (`landing/src/components/Nav.tsx`)

Fixed top bar, becomes a translucent blurred pill on scroll. Left: wordmark
**planfold** in `font-display` (lowercase, `text-2xl`, with a small indigo dot
after it). Center/right (hidden on mobile, `md:flex`): anchor links **Workflow**
(`#workflow`), **Blocks** (`#blocks`), **Models** (`#models`), **FAQ** (`#faq`).
Right CTA: a small filled button "Get early access" (`bg-ink text-paper`,
rounded-full, hover lifts to `bg-accent`). On mobile show only the wordmark +
the CTA. Use a `useState` + scroll listener (or `IntersectionObserver` on a
sentinel) to toggle a `backdrop-blur bg-paper/80 border-b border-line` class
after ~16px of scroll. Container: `max-w-6xl mx-auto px-6`, bar height ~64px,
`z-50 fixed inset-x-0 top-0`.

**Verify**: uncomment `<Nav/>`, `pnpm -C landing build` → exit 0.

### Step 6: `Hero` (`landing/src/components/Hero.tsx`) + `AppWindowMock`

The headline moment. **Dark workshop** section: `bg-night text-night-ink
relative overflow-hidden`, `min-h-screen`, content centered with generous top
padding (clear the fixed nav: `pt-32 pb-24`).

Background layers (absolutely positioned, `pointer-events-none`, behind
content with `-z-0`/content `relative z-10`):

1. `<div className="absolute inset-0 blueprint-grid opacity-60" />`
2. Two drifting indigo glows — radial gradients via inline style, e.g.
   `<div className="absolute -top-1/4 left-1/3 h-[40rem] w-[40rem] rounded-full drift" style={{ background: 'radial-gradient(circle, rgba(91,83,224,0.45), transparent 60%)', filter: 'blur(40px)' }} />`
   and a second, smaller, amber-tinted (`rgba(233,162,59,0.18)`) bottom-right
   with a different `animation-delay` so they move out of phase.
3. `<div className="absolute inset-0 grain opacity-[0.07] mix-blend-overlay" />`
4. A top fade to help the nav: optional gradient overlay.

Content (each direct child wrapped so it staggers in on load — use the
`reveal` class with increasing inline `style={{ animationDelay }}` and add
`is-visible` immediately on mount for the hero, OR simpler: apply the staggered
load animation directly with `animation: reveal-up ... forwards` and
per-element `animation-delay`; do NOT gate the hero behind IntersectionObserver
since it's above the fold):

- **Eyebrow** (mono, but in accent-on-dark — use `text-accent` lightened or
  `text-night-ink-soft`): `THE DEVELOPER'S PLAN REVIEWER`
- **Headline** (`font-display`, `text-5xl sm:text-6xl lg:text-7xl`, leading
  tight, `max-w-4xl`): two clauses, the second in italic accent:
  > You review the plan. <em class="italic text-accent">AI writes the code.</em>
- **Subhead** (`font-sans text-lg text-night-ink-soft max-w-2xl`):
  > Planfold turns a one-line ask into a structured, shapeable plan — for
  > features and bugfixes alike. Generate it, shape every block, review it like
  > a senior engineer, then hand it to Claude or Codex to execute.
- **CTAs** (flex gap): primary "Get early access" (`bg-paper text-ink`,
  rounded-full, px-6 py-3, hover `bg-accent text-white`); secondary "See the
  workflow" as a ghost link to `#workflow` with a small down-arrow glyph
  (`↓`), `text-night-ink border border-night-line` rounded-full.
- **Trust line** (mono, `text-xs text-night-ink-soft mt-6`):
  `RUNS LOCALLY · SPAWNS YOUR MODEL'S CLI OR API · CODE NEVER LEAVES YOUR MACHINE`
- **`<AppWindowMock />`** below the copy, `mt-16`, with a soft shadow and a
  subtle upward float, partially cropped by the section's bottom edge to invite
  scroll.

**`AppWindowMock`** — put it in the same file (named export) or a sibling
`AppWindowMock.tsx`. A pure-HTML/CSS stylized Planfold window on warm paper so
it pops against the dark hero:

- Outer: `rounded-xl border border-line bg-paper shadow-2xl overflow-hidden max-w-3xl mx-auto`.
- **Title bar**: `flex items-center gap-2 px-4 h-10 border-b border-line bg-rail-ish`
  with three traffic-light dots (`size-3 rounded-full` in `#e9a23b`/`#4ca06a`/`#9a948a`
  or muted greys) and a centered mono label `planfold — auth-refactor.md`.
- **Body**: two columns. Left **rail** (`w-44 border-r border-line`,
  hidden on `max-sm`): a vertical list of plan rows, each `flex items-center
  gap-2 text-sm` with a leading status dot (grey/amber/green) and a filename
  (`fix-upload-retry`, `oauth-pkce`, `db-index-audit`…). Highlight the active
  row with `bg-accent-soft`.
- **Main**: a mock plan document — an H1 in `font-display text-xl`
  ("Add PKCE to the OAuth flow"), a row with a `StatusPill status="doing"`
  (Doing) + mono meta (`feat · 3 steps`), then an **acceptance-criteria block**:
  three rows each `flex gap-2`, two with a green check `✓` and one with an
  empty checkbox `☐`, monospace-ish. Then a faux **composer** bar at the bottom:
  a rounded input outline with placeholder text "Ask AI to shape this plan…"
  and a small send affordance. Add a blinking `caret` to one line to imply live
  generation.

Keep the mock crisp and minimal — it reads as "a real, beautiful plan
document," reinforcing the product promise.

**Verify**: `pnpm -C landing dev`, open localhost — hero fills the viewport,
glows drift, copy staggers in, the window mock is legible. Then
`pnpm -C landing build` → exit 0.

### Step 7: `ShiftStrip` (`landing/src/components/ShiftStrip.tsx`)

A short manifesto band on **paper** that names the flip. `py-24`, centered,
`max-w-4xl mx-auto px-6`.

- An `Eyebrow`: `THE LOOP FLIPPED`
- A big `font-display text-3xl sm:text-4xl lg:text-5xl` statement (use `Reveal`):
  > The bottleneck moved from **writing** code to **reviewing** the plans an
  > AI executes. Planfold is built for the new job.
  (Set "writing" in `text-ink-soft line-through decoration-danger/60` and
  "reviewing" in `text-accent` to dramatize the shift.)
- Below, a full-bleed **marquee** of the workflow verbs. Outer
  `overflow-hidden border-y border-line py-5 mt-12 -mx-6`; inner
  `flex w-max marquee-track gap-8 font-mono text-sm uppercase tracking-[0.2em]
  text-ink-soft`. Render the sequence **twice** back-to-back (so the -50%
  translate loops seamlessly):
  `Generate · Shape · Review · Approve · Hand off · Ship` — separate items with
  a small accent dot `•`. Duplicate the array so the track is 200% wide.

**Verify**: marquee scrolls continuously and seamlessly; stops under reduced
motion. `pnpm -C landing build` → exit 0.

### Step 8: `Pillars` (`landing/src/components/Pillars.tsx`) — the core

This is the heart of the page: the **four pain points** the user named, each
paired with how Planfold removes it, color-coded with the status triad. Section
id `workflow` (the nav target). `py-28 max-w-6xl mx-auto px-6`.

Section header (centered, `Reveal`): `Eyebrow` `FROM ASK TO SHIPPED` + a
`font-display text-4xl lg:text-5xl` heading "Four jobs. One surface." + a
`text-ink-soft max-w-2xl mx-auto` lede: "Everything between a vague idea and a
mergeable change — without you touching the keyboard until it's time to review."

Then render **four alternating rows** from a data array. Each row: on
`lg:` a 2-column grid (`lg:grid-cols-2 gap-12 items-center`), alternating which
side the text vs. the mini-visual sits (`even:` reverse via order classes).
Wrap each row in `<Reveal delay={i * 80}>`. Each row has:

- A `StatusPill` with the mapped status, then a `font-display text-3xl` title.
- **Painpoint** line, prefixed by a small mono label `THE PAIN` in
  `text-danger`, body in `text-ink`.
- **Solution** line, prefixed by mono `WITH PLANFOLD` in `text-done`, body in
  `text-ink-soft`.
- A **mini-visual** card (`rounded-xl border border-line bg-card p-5 shadow-sm`)
  illustrating the step — small CSS mockups (described per row below). Add a
  subtle `hover:-translate-y-1 transition` lift.

Use this exact data (copy verbatim):

```ts
const PILLARS = [
  {
    status: 'todo', // grey
    kicker: '01 — Generate',
    title: 'Generate the plan',
    pain: 'A vague ticket and a blank file. You burn an hour just turning “fix the flaky upload” into something an agent won’t wreck.',
    fix: 'Describe the feature or bug in a sentence. Planfold spawns your model and drafts a structured plan — scope, ordered steps, file targets, a test plan — straight into your vault.',
  },
  {
    status: 'doing', // amber
    kicker: '02 — Shape',
    title: 'Shape & manage them',
    pain: 'AI output lands as a wall of text you can’t touch without re-prompting the whole thing — and the plans scatter across tabs.',
    fix: 'Every plan is made of shapeable blocks. Edit inline, Ask-AI on a selection, get surgical edits back — not a full regenerate. Keep every plan in a vault, tracked To do → Doing → Done.',
  },
  {
    status: 'doing', // amber/indigo — review
    kicker: '03 — Review',
    title: 'Review like a senior',
    pain: 'Reviewing AI work means rubber-stamping a diff you never scoped. No structure, no leverage, no way in.',
    fix: 'Review the plan, not the aftermath. Acceptance criteria, open questions, and decision blocks make intent auditable before a single line of code exists.',
  },
  {
    status: 'done', // green
    kicker: '04 — Hand off',
    title: 'Get it ready to ship',
    pain: 'The real intent lives in your head or a Slack thread; the agent that writes the code never sees it.',
    fix: 'Finalize the plan and hand it to the executor — Claude or Codex, CLI or API. The plan is the contract; the AI builds to it.',
  },
] as const
```

Mini-visual per row (keep simple, CSS only):
- **01 Generate**: a faux composer input ("Add PKCE to OAuth") with a `→`
  turning into three stacked skeleton "step" lines that fade in.
- **02 Shape**: a stack of block chips (`Prose`, `Criteria`, `Diff`) with one
  selected (accent ring) and a small floating "Ask AI" bubble.
- **03 Review**: an acceptance-criteria checklist (mix of `✓` green and `☐`)
  plus an "Open question" callout chip.
- **04 Hand off**: a `StatusPill done` "Done" + two model chips
  ("Claude · CLI", "Codex · API") with green ready dots and a `→ execute` arrow.

**Verify**: rows alternate sides on desktop, stack on mobile; status colors
correct. `pnpm -C landing build` → exit 0.

### Step 9: `BlockBento` (`landing/src/components/BlockBento.tsx`)

Showcases that plans are **structured blocks**. Section id `blocks`.
`py-28 max-w-6xl mx-auto px-6`, `bg-subtle`-like tint (use
`bg-[#fbfaf7]` via the paper family — or a faint `bg-accent-soft/30`).

Header: `Eyebrow` `NOT A WALL OF TEXT` + `font-display text-4xl` heading
"Shapeable blocks." + lede "Plans are built from typed blocks you can edit,
reorder, and review — the same primitives the app renders."

A **bento grid** (`grid grid-cols-2 lg:grid-cols-4 gap-4 auto-rows-[minmax(9rem,auto)]`)
of block cards, some spanning 2 cols/rows for rhythm. Each card:
`rounded-xl border border-line bg-card p-5 hover:-translate-y-1 transition
shadow-sm`, with a mono kicker, a `font-display text-xl` name, a one-line
description, and a tiny inline preview. Wrap the grid items in `Reveal` with
staggered delays. Cards (verbatim names + one-liners):

- **Acceptance criteria** (span 2) — "Checkable done conditions the AI builds
  toward." preview: 3 checklist rows.
- **Open questions** — "Surface unknowns before code, not after."
- **Code diff** — "Show the exact change shape inline." preview: a 2-line
  `+`/`-` diff in `font-mono` on `bg-code`.
- **Decision matrix** (span 2) — "Weigh options in a table." preview: a tiny
  2×3 grid.
- **Sequence diagram** — "Trace the flow between actors."
- **Callout** — "Pin the constraint that must not break."
- **File refs** — "Point at the exact files in scope."
- **Fork / branch** — "Capture a choice and its branches."

**Verify**: bento tiles render with varied spans, hover lift works.
`pnpm -C landing build` → exit 0.

### Step 10: `HowItWorks`, `Models`, `Faq`

**`HowItWorks`** (`HowItWorks.tsx`) — three numbered steps on paper, `py-28
max-w-6xl mx-auto px-6`. Header eyebrow `THREE MOVES`, heading "How it works."
Three columns (`grid md:grid-cols-3 gap-8`), each `Reveal`-staggered with a big
`font-display text-5xl text-accent` numeral (01/02/03), a title, and a line:
- **01 Describe** — "One sentence: the feature to add or the bug to kill."
- **02 Shape & review** — "Edit blocks, ask follow-ups, tighten the criteria
  until the plan is right."
- **03 Hand to AI** — "Send the finished plan to Claude or Codex and review the
  result against your own criteria."
Connect the numerals with a thin `border-t border-dashed border-line` on `md:`.

**`Models`** (`Models.tsx`) — id `models`. "Bring your own model." `py-28`,
centered header (eyebrow `YOUR MODELS, YOUR MACHINE`, heading "Bring your own
model.", lede "Planfold spawns the model you choose, locally. Switch per plan."
). Two **provider cards** side by side (`grid sm:grid-cols-2 gap-6 max-w-3xl
mx-auto`), each `rounded-xl border border-line bg-card p-6`:
- **Claude** — models row as chips: `Opus 4.8`, `Sonnet 4.6`, `Haiku 4.5`;
  transports: two pills `CLI` and `API` with green ready dots.
- **Codex** — chips: `GPT-5.5`, `GPT-5.4`, `GPT-5.4 Mini`; transports `CLI`,
  `API`.
Below the cards, a centered mono reassurance line:
`LOCAL EXECUTION · YOUR KEYS · YOUR CODE STAYS PUT`.
(Use the exact model names — they come from the app's `models.ts`.)

**`Faq`** (`Faq.tsx`) — id `faq`. `py-28 max-w-3xl mx-auto px-6`. Header eyebrow
`QUESTIONS` + heading "Good questions." An accordion built with the native
`<details>`/`<summary>` element (no JS, accessible): each item
`border-b border-line py-4`, summary in `font-display text-xl cursor-pointer
list-none flex justify-between` with a `+`/`−` indicator (rotate via
`group-open:`), body in `text-ink-soft mt-3`. Items (verbatim):
- **Does my code leave my machine?** "No. Planfold runs locally and spawns the
  model CLI or API you configure in your own environment. Your code stays on
  your machine."
- **Which models can I use?** "Claude — Opus 4.8, Sonnet 4.6, Haiku 4.5 — and
  Codex — GPT-5.5, GPT-5.4, GPT-5.4 Mini. Over CLI or API."
- **Is it only for new features?** "No. Features and bugfixes both. A bug
  becomes a plan with a repro, a root-cause, and ordered fix steps."
- **Do I have to write the plan myself?** "No — the AI drafts it. Your job is to
  shape and review it until it’s right."
- **What stage is Planfold at?** "Early — v0.0.1. Get early access and help
  shape the roadmap."

**Verify**: `<details>` toggles open/closed, indicator rotates.
`pnpm -C landing build` → exit 0.

### Step 11: `FinalCta` + `Footer`

**`FinalCta`** (`FinalCta.tsx`) — bracket the page with the dark workshop again.
`bg-night text-night-ink relative overflow-hidden py-32 text-center`. Reuse the
`blueprint-grid` + one drifting indigo glow + `grain` background layers from the
hero. Centered content (`Reveal`): a `font-display text-5xl lg:text-6xl`
headline:
> Stop grinding. <em class="italic text-accent">Start reviewing.</em>

A `text-night-ink-soft max-w-xl mx-auto` line: "Be among the first developers to
make the AI do the typing." Then a CTA: an email-capture row — a styled
`<input type="email">` (`bg-night-soft border border-night-line rounded-full
px-5 py-3`) + a "Get early access" button (`bg-paper text-ink` → hover
`bg-accent text-white`). The form should `preventDefault` on submit and show a
simple "Thanks — we’ll be in touch." inline state via `useState` (no backend;
this is a placeholder — note it in Maintenance).

**`Footer`** (`Footer.tsx`) — `bg-night text-night-ink-soft border-t
border-night-line py-12`. `max-w-6xl mx-auto px-6 flex flex-col sm:flex-row
justify-between gap-6`. Left: wordmark **planfold** (`font-display text-night-ink
text-xl`) + tagline "A planner for developers." Right: small mono links column
(Workflow / Blocks / Models / FAQ anchors) and a line
`© 2026 Planfold · v0.0.1`. Keep it quiet.

**Verify**: full page scroll-through; dark→paper→dark rhythm reads well; all
sections reveal on scroll; reduced-motion disables animation.
`pnpm -C landing build` → exit 0 and `pnpm -C landing typecheck` → exit 0.

## Test plan

There is no unit-test harness in this standalone project (a marketing page;
adding Vitest is out of scope). Verification is the **build + typecheck gates**
plus a **manual visual checklist** run in `pnpm -C landing dev`:

- [ ] Page loads with no console errors and no network 404s (except acceptable
      font requests succeeding).
- [ ] Hero copy staggers in on load; glows drift; window mock is legible.
- [ ] Every section below the fold reveals on scroll (not all at once on load).
- [ ] The four Pillars rows alternate sides on desktop and stack on mobile;
      status pill colors are grey/amber/amber/green top to bottom.
- [ ] Marquee loops seamlessly.
- [ ] FAQ `<details>` open/close works via keyboard (Tab + Enter).
- [ ] Resize to 375px wide: nothing overflows horizontally; nav collapses to
      wordmark + CTA.
- [ ] Toggle OS "reduce motion": no animations play, all content is visible.
- [ ] Lighthouse (optional, in dev tools) accessibility ≥ 90.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `pnpm -C landing install` exits 0.
- [ ] `pnpm -C landing typecheck` exits 0, no errors.
- [ ] `pnpm -C landing build` exits 0; `landing/dist/index.html` exists.
- [ ] `landing/package.json` runtime `dependencies` are exactly `react` and
      `react-dom` — no animation/UI library was added
      (`grep -E '"(framer-motion|motion|gsap|@react-spring|styled-components|@mui|antd)"' landing/package.json` returns nothing).
- [ ] No files outside `landing/` are modified except the status row in
      `docs/plans/README.md` (`git status` shows only `landing/` additions +
      that one file).
- [ ] All ten section components exist under `landing/src/components/` and are
      rendered by `App.tsx` (no commented-out imports remain).
- [ ] `docs/plans/README.md` status row for 116 updated to DONE.

## STOP conditions

Stop and report back (do not improvise) if:

- `landing/` already exists with content at the start (drift check) — someone
  began this work.
- `@tailwindcss/vite` v4 fails to resolve the `@theme` tokens (utilities like
  `bg-paper`, `text-accent`, `text-done` don't apply). If Tailwind v4's
  `@tailwindcss/vite` plugin is unavailable in your environment, STOP — do not
  silently fall back to Tailwind v3 / PostCSS config, hand-rolled CSS, or
  inline styles for the whole page; report so the approach can be confirmed.
- A pinned dependency version above is unavailable from the registry — report
  the resolution error rather than guessing a different major version (a Tailwind
  v3 downgrade in particular would break every `@theme` token).
- The build needs a runtime dependency beyond `react`/`react-dom` to satisfy
  the design — report instead of adding it (the design is intentionally
  dependency-free).

## Maintenance notes

For whoever owns this after it lands:

- **Decoupled by design.** `landing/` is its own project; it does not share the
  root `package.json`, lockfile, or build. Keep it that way unless a deliberate
  monorepo decision is made.
- **Deferred follow-ups** (do not scope-creep this plan):
  - **Email capture is a placeholder** — `FinalCta` only fakes a success state.
    Wire it to a real provider (Formspree/ConvertKit/own endpoint) in a
    follow-up.
  - **No CI / deploy config** added. A follow-up should add a deploy target
    (Vercel/Netlify/GH Pages) and, if GH Pages on a subpath, set `base` in
    `vite.config.ts`.
  - **WebGL shader hero** — the references (shaders.com) suggest a richer
    animated hero. The CSS gradient-mesh is the intentional, dependency-free
    baseline; a WebGL/OGL shader background is a deferred enhancement that must
    keep the `prefers-reduced-motion` and no-heavy-dependency constraints in
    mind.
  - **Real screenshots** — `AppWindowMock` is a CSS facsimile. Swap in real
    app screenshots once captures exist.
  - **Open Graph / social image + favicon** — add `og:` tags and a favicon in a
    follow-up.
- **Brand drift**: the palette and model lists are copied from the app
  (`global.css`, `models.ts`). If the app rebrands or the model lineup changes,
  update `landing/src/index.css` tokens and `Models`/`Faq` copy to match.
- **What a reviewer should scrutinize**: that no purple-on-white-gradient
  cliché crept in; that the status-triad mapping is correct; that reduced-motion
  truly disables all animation; that nothing under `src/` was touched.
</content>
</invoke>
