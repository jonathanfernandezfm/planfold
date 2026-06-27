import type React from 'react'
import { Eyebrow, Reveal, StatusPill } from './primitives'

function GenerateVisual() {
  return (
    <div className="rounded-xl border border-line bg-card p-5 shadow-sm hover:-translate-y-1 transition-transform duration-200">
      <div className="rounded-full border border-line bg-paper px-4 py-2 text-sm text-ink-soft font-mono mb-4">
        Add PKCE to OAuth →
      </div>
      <div className="flex flex-col gap-2">
        {['Scope: auth module', 'Step 1: gen verifier', 'Step 2: swap endpoint'].map((s, i) => (
          <div
            key={i}
            className="h-7 rounded bg-accent-soft/60 flex items-center px-3 font-mono text-xs text-accent"
            style={{ opacity: 1 - i * 0.2 }}
          >
            {s}
          </div>
        ))}
      </div>
    </div>
  )
}

function ShapeVisual() {
  return (
    <div className="rounded-xl border border-line bg-card p-5 shadow-sm hover:-translate-y-1 transition-transform duration-200">
      <div className="flex flex-col gap-2">
        {[
          { label: 'Prose', active: false },
          { label: 'Criteria', active: true },
          { label: 'Diff', active: false },
        ].map(({ label, active }) => (
          <div
            key={label}
            className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-mono ${
              active
                ? 'ring-2 ring-accent bg-accent-soft text-accent'
                : 'border border-line bg-paper text-ink-soft'
            }`}
          >
            <span>{label}</span>
            {active && (
              <span className="text-xs bg-accent text-white px-2 py-0.5 rounded-full">
                Ask AI
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function ReviewVisual() {
  return (
    <div className="rounded-xl border border-line bg-card p-5 shadow-sm hover:-translate-y-1 transition-transform duration-200">
      <div className="font-mono text-xs text-ink-soft uppercase tracking-wider mb-3">
        Acceptance criteria
      </div>
      <div className="flex flex-col gap-1.5 mb-3">
        <div className="flex gap-2 text-sm"><span className="text-done">✓</span><span>Auth uses PKCE</span></div>
        <div className="flex gap-2 text-sm"><span className="text-done">✓</span><span>Revocation handled</span></div>
        <div className="flex gap-2 text-sm"><span className="text-ink-soft">☐</span><span className="text-ink-soft">E2E test written</span></div>
      </div>
      <div className="rounded-lg border border-doing/30 bg-doing/10 px-3 py-2 text-xs text-doing font-mono">
        Open question: token storage strategy?
      </div>
    </div>
  )
}

function HandoffVisual() {
  return (
    <div className="rounded-xl border border-line bg-card p-5 shadow-sm hover:-translate-y-1 transition-transform duration-200">
      <div className="flex items-center gap-3 mb-4">
        <StatusPill status="done">Done</StatusPill>
        <span className="font-mono text-xs text-ink-soft">ready to execute</span>
      </div>
      <div className="flex flex-col gap-2">
        {[
          { label: 'Claude · CLI', ready: true },
          { label: 'Codex · API', ready: true },
        ].map(({ label, ready }) => (
          <div
            key={label}
            className="flex items-center justify-between rounded-lg border border-line bg-paper px-3 py-2 text-sm font-mono"
          >
            <span className="text-ink">{label}</span>
            <div className="flex items-center gap-2 text-xs text-done">
              {ready && <span className="size-1.5 rounded-full bg-done" />}
              → execute
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

type PillarStatus = 'todo' | 'doing' | 'done'

interface Pillar {
  status: PillarStatus
  kicker: string
  title: string
  pain: string
  fix: string
  Visual: () => React.ReactElement
}

const PILLARS: Pillar[] = [
  {
    status: 'todo',
    kicker: '01 — Generate',
    title: 'Generate the plan',
    pain: "A vague ticket and a blank file. You burn an hour just turning \"fix the flaky upload\" into something an agent won't wreck.",
    fix: 'Describe the feature or bug in a sentence. Planfold spawns your model and drafts a structured plan — scope, ordered steps, file targets, a test plan — straight into your vault.',
    Visual: GenerateVisual,
  },
  {
    status: 'doing',
    kicker: '02 — Shape',
    title: 'Shape & manage them',
    pain: "AI output lands as a wall of text you can't touch without re-prompting the whole thing — and the plans scatter across tabs.",
    fix: 'Every plan is made of shapeable blocks. Edit inline, Ask-AI on a selection, get surgical edits back — not a full regenerate. Keep every plan in a vault, tracked To do → Doing → Done.',
    Visual: ShapeVisual,
  },
  {
    status: 'doing',
    kicker: '03 — Review',
    title: 'Review like a senior',
    pain: 'Reviewing AI work means rubber-stamping a diff you never scoped. No structure, no leverage, no way in.',
    fix: 'Review the plan, not the aftermath. Acceptance criteria, open questions, and decision blocks make intent auditable before a single line of code exists.',
    Visual: ReviewVisual,
  },
  {
    status: 'done',
    kicker: '04 — Hand off',
    title: 'Get it ready to ship',
    pain: 'The real intent lives in your head or a Slack thread; the agent that writes the code never sees it.',
    fix: 'Finalize the plan and hand it to the executor — Claude or Codex, CLI or API. The plan is the contract; the AI builds to it.',
    Visual: HandoffVisual,
  },
]

export function Pillars() {
  return (
    <section id="workflow" className="py-28">
      <div className="max-w-6xl mx-auto px-6">
        {/* Section header */}
        <Reveal className="text-center mb-16">
          <Eyebrow>From Ask to Shipped</Eyebrow>
          <h2 className="font-display text-4xl lg:text-5xl mt-3">
            Four jobs. One surface.
          </h2>
          <p className="text-ink-soft max-w-2xl mx-auto mt-4 leading-relaxed">
            Everything between a vague idea and a mergeable change — without you
            touching the keyboard until it's time to review.
          </p>
        </Reveal>

        {/* Pillar rows */}
        <div className="flex flex-col gap-20">
          {PILLARS.map((pillar, i) => {
            const { Visual } = pillar
            return (
              <Reveal key={pillar.kicker} delay={i * 80}>
                <div className="grid lg:grid-cols-2 gap-12 items-center">
                  {/* Text side */}
                  <div className={i % 2 === 1 ? 'lg:order-2' : ''}>
                    <div className="flex items-center gap-3 mb-3">
                      <StatusPill status={pillar.status}>
                        {pillar.status === 'todo'
                          ? 'To do'
                          : pillar.status === 'doing'
                          ? 'Doing'
                          : 'Done'}
                      </StatusPill>
                      <span className="font-mono text-xs text-ink-soft uppercase tracking-wider">
                        {pillar.kicker}
                      </span>
                    </div>
                    <h3 className="font-display text-3xl mb-5">{pillar.title}</h3>
                    <div className="mb-3">
                      <span className="font-mono text-xs text-danger uppercase tracking-wider">
                        The pain
                      </span>
                      <p className="mt-1 text-ink leading-relaxed">{pillar.pain}</p>
                    </div>
                    <div>
                      <span className="font-mono text-xs text-done uppercase tracking-wider">
                        With Planfold
                      </span>
                      <p className="mt-1 text-ink-soft leading-relaxed">{pillar.fix}</p>
                    </div>
                  </div>
                  {/* Visual side */}
                  <div className={i % 2 === 1 ? 'lg:order-1' : ''}>
                    <Visual />
                  </div>
                </div>
              </Reveal>
            )
          })}
        </div>
      </div>
    </section>
  )
}
