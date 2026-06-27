import { Eyebrow, Reveal } from './primitives'

const VERBS = ['Generate', 'Shape', 'Review', 'Approve', 'Hand off', 'Ship']

export function ShiftStrip() {
  // Duplicate so the marquee loops at -50%
  const items = [...VERBS, ...VERBS]

  return (
    <section className="py-24">
      <div className="max-w-4xl mx-auto px-6">
        <Reveal>
          <Eyebrow>The Loop Flipped</Eyebrow>
        </Reveal>
        <Reveal delay={80}>
          <p className="font-display text-3xl sm:text-4xl lg:text-5xl mt-4 leading-tight">
            The bottleneck moved from{' '}
            <span className="text-ink-soft line-through decoration-danger/60">
              writing
            </span>{' '}
            code to{' '}
            <span className="text-accent">reviewing</span>{' '}
            the plans an AI executes. Planfold is built for the new job.
          </p>
        </Reveal>
      </div>

      {/* Full-bleed marquee */}
      <div className="overflow-hidden border-y border-line py-5 mt-12">
        <div className="marquee-track flex w-max gap-8 font-mono text-sm uppercase tracking-[0.2em] text-ink-soft">
          {items.map((verb, i) => (
            <span key={i} className="flex items-center gap-8 whitespace-nowrap">
              {verb}
              <span className="text-accent text-base leading-none">•</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}
