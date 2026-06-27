import { Eyebrow, Reveal } from './primitives'

const ITEMS = [
  {
    q: 'Does my code leave my machine?',
    a: 'No. Planfold runs locally and spawns the model CLI or API you configure in your own environment. Your code stays on your machine.',
  },
  {
    q: 'Which models can I use?',
    a: 'Claude — Opus 4.8, Sonnet 4.6, Haiku 4.5 — and Codex — GPT-5.5, GPT-5.4, GPT-5.4 Mini. Over CLI or API.',
  },
  {
    q: 'Is it only for new features?',
    a: 'No. Features and bugfixes both. A bug becomes a plan with a repro, a root-cause, and ordered fix steps.',
  },
  {
    q: 'Do I have to write the plan myself?',
    a: "No — the AI drafts it. Your job is to shape and review it until it's right.",
  },
  {
    q: 'What stage is Planfold at?',
    a: 'Early — v0.0.1. Get early access and help shape the roadmap.',
  },
]

export function Faq() {
  return (
    <section id="faq" className="py-28">
      <div className="max-w-3xl mx-auto px-6">
        <Reveal className="text-center mb-12">
          <Eyebrow>Questions</Eyebrow>
          <h2 className="font-display text-4xl mt-3">Good questions.</h2>
        </Reveal>

        <div className="flex flex-col">
          {ITEMS.map((item, i) => (
            <Reveal key={i} delay={i * 60}>
              <details className="group border-b border-line py-4">
                <summary className="font-display text-xl cursor-pointer list-none flex justify-between items-center gap-4">
                  <span>{item.q}</span>
                  <span className="font-sans text-ink-soft flex-shrink-0 group-open:rotate-45 transition-transform duration-200 text-2xl leading-none">
                    +
                  </span>
                </summary>
                <p className="text-ink-soft mt-3 leading-relaxed">{item.a}</p>
              </details>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
