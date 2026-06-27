import { useState } from 'react'
import { Reveal } from './primitives'

export function FinalCta() {
  const [submitted, setSubmitted] = useState(false)
  const [email, setEmail] = useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
  }

  return (
    <section
      id="early-access"
      className="bg-night text-night-ink relative overflow-hidden py-32 text-center"
    >
      {/* Background layers */}
      <div className="absolute inset-0 blueprint-grid opacity-60 pointer-events-none" />
      <div
        className="absolute top-0 left-1/2 -translate-x-1/2 h-[36rem] w-[36rem] rounded-full drift pointer-events-none"
        style={{
          background: 'radial-gradient(circle, rgba(91,83,224,0.4), transparent 60%)',
          filter: 'blur(48px)',
        }}
      />
      <div className="absolute inset-0 grain opacity-[0.07] mix-blend-overlay pointer-events-none" />

      {/* Content */}
      <div className="relative z-10 max-w-3xl mx-auto px-6">
        <Reveal>
          <h2 className="font-display text-5xl lg:text-6xl leading-tight">
            Stop grinding.{' '}
            <em className="italic text-accent" style={{ fontStyle: 'italic' }}>
              Start reviewing.
            </em>
          </h2>
          <p className="text-night-ink-soft max-w-xl mx-auto mt-6 text-lg leading-relaxed">
            Be among the first developers to make the AI do the typing.
          </p>

          <div className="mt-10">
            {submitted ? (
              <p className="font-mono text-sm text-done tracking-wider">
                Thanks — we'll be in touch.
              </p>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto"
              >
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="flex-1 bg-night-soft border border-night-line rounded-full px-5 py-3 text-night-ink placeholder:text-night-ink-soft font-sans text-sm outline-none focus:border-accent/60 transition-colors"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center px-6 py-3 rounded-full bg-paper text-ink font-medium hover:bg-accent hover:text-white transition-colors duration-200 whitespace-nowrap"
                >
                  Get early access
                </button>
              </form>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  )
}
