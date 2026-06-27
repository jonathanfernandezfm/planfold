import { Eyebrow, Reveal } from './primitives'

const PROVIDERS = [
  {
    name: 'Claude',
    logo: 'C',
    models: ['Opus 4.8', 'Sonnet 4.6', 'Haiku 4.5'],
    transports: ['CLI', 'API'],
  },
  {
    name: 'Codex',
    logo: '</> ',
    models: ['GPT-5.5', 'GPT-5.4', 'GPT-5.4 Mini'],
    transports: ['CLI', 'API'],
  },
]

export function Models() {
  return (
    <section id="models" className="py-28 bg-[#fbfaf7]">
      <div className="max-w-6xl mx-auto px-6 text-center">
        <Reveal>
          <Eyebrow>Your models, your machine</Eyebrow>
          <h2 className="font-display text-4xl mt-3">Bring your own model.</h2>
          <p className="text-ink-soft max-w-2xl mx-auto mt-4 leading-relaxed">
            Planfold spawns the model you choose, locally. Switch per plan.
          </p>
        </Reveal>

        <div className="grid sm:grid-cols-2 gap-6 max-w-3xl mx-auto mt-12">
          {PROVIDERS.map((provider, i) => (
            <Reveal key={provider.name} delay={i * 100}>
              <div className="rounded-xl border border-line bg-card p-6 text-left shadow-sm">
                <div className="font-display text-2xl mb-4">{provider.name}</div>
                <div className="flex flex-wrap gap-2 mb-4">
                  {provider.models.map((model) => (
                    <span
                      key={model}
                      className="inline-flex items-center px-2.5 py-1 rounded-full border border-line bg-paper font-mono text-xs text-ink"
                    >
                      {model}
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  {provider.transports.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-done/30 bg-done/10 font-mono text-xs text-done"
                    >
                      <span className="size-1.5 rounded-full bg-done" />
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </Reveal>
          ))}
        </div>

        <Reveal delay={200}>
          <p className="font-mono text-xs text-ink-soft tracking-[0.15em] uppercase mt-10">
            Local execution · Your keys · Your code stays put
          </p>
        </Reveal>
      </div>
    </section>
  )
}
