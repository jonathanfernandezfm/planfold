import { Eyebrow, Reveal } from './primitives'

const STEPS = [
  {
    num: '01',
    title: 'Describe',
    body: 'One sentence: the feature to add or the bug to kill.',
  },
  {
    num: '02',
    title: 'Shape & review',
    body: 'Edit blocks, ask follow-ups, tighten the criteria until the plan is right.',
  },
  {
    num: '03',
    title: 'Hand to AI',
    body: 'Send the finished plan to Claude or Codex and review the result against your own criteria.',
  },
]

export function HowItWorks() {
  return (
    <section className="py-28">
      <div className="max-w-6xl mx-auto px-6">
        <Reveal className="text-center mb-16">
          <Eyebrow>Three moves</Eyebrow>
          <h2 className="font-display text-4xl mt-3">How it works.</h2>
        </Reveal>

        <div className="grid md:grid-cols-3 gap-8">
          {STEPS.map((step, i) => (
            <Reveal key={step.num} delay={i * 100}>
              <div className={`relative ${i < STEPS.length - 1 ? 'md:after:absolute md:after:top-10 md:after:right-0 md:after:w-1/3 md:after:border-t md:after:border-dashed md:after:border-line' : ''}`}>
                <div className="font-display text-5xl text-accent leading-none mb-4">
                  {step.num}
                </div>
                <h3 className="font-display text-2xl mb-2">{step.title}</h3>
                <p className="text-ink-soft leading-relaxed">{step.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
