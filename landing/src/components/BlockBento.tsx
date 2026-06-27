import type { ReactNode } from 'react'
import { Eyebrow, Reveal } from './primitives'

type BlockCard = {
  kicker: string
  name: string
  desc: string
  span?: string
  preview: ReactNode
}

const BLOCKS: BlockCard[] = [
  {
    kicker: 'block type',
    name: 'Acceptance criteria',
    desc: 'Checkable done conditions the AI builds toward.',
    span: 'col-span-2',
    preview: (
      <div className="flex flex-col gap-1 mt-2">
        {['Auth uses PKCE by default', 'Token refresh handled', 'E2E test coverage'].map((c, i) => (
          <div key={i} className="flex gap-2 text-xs font-mono text-ink-soft">
            <span className={i < 2 ? 'text-done' : ''}>{i < 2 ? '✓' : '☐'}</span>
            <span>{c}</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    kicker: 'block type',
    name: 'Open questions',
    desc: 'Surface unknowns before code, not after.',
    preview: (
      <div className="mt-2 rounded border border-doing/30 bg-doing/10 px-2 py-1.5 text-xs font-mono text-doing">
        ? Token storage strategy
      </div>
    ),
  },
  {
    kicker: 'block type',
    name: 'Code diff',
    desc: 'Show the exact change shape inline.',
    preview: (
      <div className="mt-2 rounded bg-code p-2 font-mono text-xs">
        <div className="text-done">+ code_verifier = gen()</div>
        <div className="text-danger">- implicit_grant()</div>
      </div>
    ),
  },
  {
    kicker: 'block type',
    name: 'Decision matrix',
    desc: 'Weigh options in a table.',
    span: 'col-span-2',
    preview: (
      <div className="mt-2 grid grid-cols-3 gap-px bg-line rounded overflow-hidden text-xs font-mono">
        {['Option', 'Perf', 'Risk', 'JWT', '★★★', 'Low', 'Session', '★★', 'Med'].map((c, i) => (
          <div key={i} className={`px-2 py-1 bg-card ${i < 3 ? 'text-ink-soft' : 'text-ink'}`}>
            {c}
          </div>
        ))}
      </div>
    ),
  },
  {
    kicker: 'block type',
    name: 'Sequence diagram',
    desc: 'Trace the flow between actors.',
    preview: (
      <div className="mt-2 font-mono text-xs text-ink-soft">
        <div>Client → Auth → Token</div>
        <div className="ml-4 text-accent">↓ PKCE</div>
      </div>
    ),
  },
  {
    kicker: 'block type',
    name: 'Callout',
    desc: 'Pin the constraint that must not break.',
    preview: (
      <div className="mt-2 rounded border-l-2 border-danger bg-danger/10 px-3 py-1.5 text-xs text-danger font-mono">
        ⚠ Never store raw tokens in localStorage
      </div>
    ),
  },
  {
    kicker: 'block type',
    name: 'File refs',
    desc: 'Point at the exact files in scope.',
    preview: (
      <div className="mt-2 font-mono text-xs text-accent">
        <div>src/auth/pkce.ts</div>
        <div>src/api/token.ts</div>
      </div>
    ),
  },
  {
    kicker: 'block type',
    name: 'Fork / branch',
    desc: 'Capture a choice and its branches.',
    preview: (
      <div className="mt-2 font-mono text-xs text-ink-soft">
        <div className="text-ink">If: user has session</div>
        <div className="ml-3">→ refresh token</div>
        <div className="ml-3">→ re-auth</div>
      </div>
    ),
  },
]

export function BlockBento() {
  return (
    <section id="blocks" className="py-28 bg-[#fbfaf7]">
      <div className="max-w-6xl mx-auto px-6">
        <Reveal className="text-center mb-12">
          <Eyebrow>Not a wall of text</Eyebrow>
          <h2 className="font-display text-4xl mt-3">Shapeable blocks.</h2>
          <p className="text-ink-soft max-w-2xl mx-auto mt-4 leading-relaxed">
            Plans are built from typed blocks you can edit, reorder, and review —
            the same primitives the app renders.
          </p>
        </Reveal>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 auto-rows-[minmax(9rem,auto)]">
          {BLOCKS.map((block, i) => (
            <Reveal
              key={block.name}
              delay={i * 50}
              className={block.span ?? ''}
            >
              <div className="h-full rounded-xl border border-line bg-card p-5 hover:-translate-y-1 transition-transform duration-200 shadow-sm">
                <span className="font-mono text-[0.65rem] uppercase tracking-widest text-ink-soft">
                  {block.kicker}
                </span>
                <h3 className="font-display text-xl mt-1">{block.name}</h3>
                <p className="text-xs text-ink-soft mt-1 leading-relaxed">{block.desc}</p>
                {block.preview}
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
