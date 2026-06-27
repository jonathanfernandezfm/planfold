import { StatusPill } from './primitives'

export function AppWindowMock() {
  return (
    <div className="rounded-xl border border-line bg-paper shadow-2xl overflow-hidden max-w-3xl mx-auto">
      {/* Title bar */}
      <div className="flex items-center gap-2 px-4 h-10 border-b border-line bg-code">
        <span className="size-3 rounded-full bg-doing" />
        <span className="size-3 rounded-full bg-done" />
        <span className="size-3 rounded-full bg-todo" />
        <span className="flex-1 text-center font-mono text-xs text-ink-soft">
          planfold — auth-refactor.md
        </span>
      </div>
      {/* Body */}
      <div className="flex min-h-[280px] sm:min-h-[320px]">
        {/* Rail */}
        <div className="hidden sm:flex flex-col w-44 border-r border-line py-2 flex-shrink-0">
          {[
            { name: 'fix-upload-retry', status: 'done' as const },
            { name: 'oauth-pkce', status: 'doing' as const, active: true },
            { name: 'db-index-audit', status: 'todo' as const },
            { name: 'rate-limit-fix', status: 'todo' as const },
          ].map((item) => (
            <div
              key={item.name}
              className={`flex items-center gap-2 px-3 py-2 text-xs font-mono ${
                item.active ? 'bg-accent-soft text-accent' : 'text-ink-soft hover:bg-code'
              }`}
            >
              <span
                className={`size-1.5 rounded-full flex-shrink-0 ${
                  item.status === 'done'
                    ? 'bg-done'
                    : item.status === 'doing'
                    ? 'bg-doing'
                    : 'bg-todo'
                }`}
              />
              <span className="truncate">{item.name}</span>
            </div>
          ))}
        </div>
        {/* Main content */}
        <div className="flex-1 p-5 flex flex-col gap-3">
          <h2 className="font-display text-xl text-ink leading-tight">
            Add PKCE to the OAuth flow
          </h2>
          <div className="flex items-center gap-3">
            <StatusPill status="doing">Doing</StatusPill>
            <span className="font-mono text-xs text-ink-soft">feat · 3 steps</span>
          </div>
          {/* Acceptance criteria block */}
          <div className="rounded-lg border border-line bg-code p-3 mt-1">
            <div className="font-mono text-xs text-ink-soft uppercase tracking-wider mb-2">
              Acceptance criteria
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-start gap-2 text-sm">
                <span className="text-done font-mono mt-0.5">✓</span>
                <span className="text-ink">Auth code flow uses PKCE by default</span>
              </div>
              <div className="flex items-start gap-2 text-sm">
                <span className="text-done font-mono mt-0.5">✓</span>
                <span className="text-ink">Token refresh handles revocation gracefully</span>
              </div>
              <div className="flex items-start gap-2 text-sm">
                <span className="text-ink-soft font-mono mt-0.5">☐</span>
                <span className="text-ink-soft">
                  E2E test covers the full code + token exchange
                  <span className="caret ml-0.5" />
                </span>
              </div>
            </div>
          </div>
          {/* Composer bar */}
          <div className="mt-auto flex items-center gap-2 rounded-full border border-line bg-paper px-4 py-2">
            <span className="flex-1 text-sm text-ink-soft">
              Ask AI to shape this plan…
            </span>
            <button
              className="size-6 rounded-full bg-accent flex items-center justify-center flex-shrink-0"
              aria-label="Send"
            >
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                <path d="M1 9L9 1M9 1H3M9 1V7" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function Hero() {
  return (
    <section className="bg-night text-night-ink relative overflow-hidden min-h-screen pt-32 pb-24">
      {/* Background layers */}
      <div className="absolute inset-0 blueprint-grid opacity-60 pointer-events-none" />
      <div
        className="absolute -top-1/4 left-1/3 h-[40rem] w-[40rem] rounded-full drift pointer-events-none"
        style={{
          background: 'radial-gradient(circle, rgba(91,83,224,0.45), transparent 60%)',
          filter: 'blur(40px)',
        }}
      />
      <div
        className="absolute bottom-0 right-0 h-[28rem] w-[28rem] rounded-full drift pointer-events-none"
        style={{
          background: 'radial-gradient(circle, rgba(233,162,59,0.18), transparent 60%)',
          filter: 'blur(48px)',
          animationDelay: '-11s',
        }}
      />
      <div className="absolute inset-0 grain opacity-[0.07] mix-blend-overlay pointer-events-none" />

      {/* Content */}
      <div className="relative z-10 max-w-6xl mx-auto px-6 flex flex-col items-start gap-6">
        {/* Eyebrow */}
        <div
          className="reveal is-visible"
          style={{ animation: 'reveal-up 0.6s cubic-bezier(0.2, 0.7, 0.2, 1) forwards', animationDelay: '0ms' }}
        >
          <span className="font-mono text-xs uppercase tracking-[0.22em] text-night-ink-soft">
            The Developer's Plan Reviewer
          </span>
        </div>

        {/* Headline */}
        <div
          className="reveal is-visible"
          style={{ animation: 'reveal-up 0.7s cubic-bezier(0.2, 0.7, 0.2, 1) forwards', animationDelay: '80ms' }}
        >
          <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl leading-[1.05] max-w-4xl">
            You review the plan.{' '}
            <em className="italic text-accent not-italic" style={{ fontStyle: 'italic' }}>
              AI writes the code.
            </em>
          </h1>
        </div>

        {/* Subhead */}
        <div
          className="reveal is-visible"
          style={{ animation: 'reveal-up 0.7s cubic-bezier(0.2, 0.7, 0.2, 1) forwards', animationDelay: '160ms' }}
        >
          <p className="font-sans text-lg text-night-ink-soft max-w-2xl leading-relaxed">
            Planfold turns a one-line ask into a structured, shapeable plan — for
            features and bugfixes alike. Generate it, shape every block, review it like
            a senior engineer, then hand it to Claude or Codex to execute.
          </p>
        </div>

        {/* CTAs */}
        <div
          className="reveal is-visible flex flex-wrap gap-4"
          style={{ animation: 'reveal-up 0.7s cubic-bezier(0.2, 0.7, 0.2, 1) forwards', animationDelay: '240ms' }}
        >
          <a
            href="#early-access"
            className="inline-flex items-center px-6 py-3 rounded-full bg-paper text-ink font-medium hover:bg-accent hover:text-white transition-colors duration-200"
          >
            Get early access
          </a>
          <a
            href="#workflow"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full border border-night-line text-night-ink hover:border-accent/60 transition-colors duration-200"
          >
            See the workflow
            <span aria-hidden="true">↓</span>
          </a>
        </div>

        {/* Trust line */}
        <div
          className="reveal is-visible"
          style={{ animation: 'reveal-up 0.7s cubic-bezier(0.2, 0.7, 0.2, 1) forwards', animationDelay: '320ms' }}
        >
          <p className="font-mono text-xs text-night-ink-soft tracking-[0.15em] uppercase">
            Runs locally · Spawns your model's CLI or API · Code never leaves your machine
          </p>
        </div>

        {/* App window mock */}
        <div
          className="reveal is-visible w-full mt-10"
          style={{ animation: 'reveal-up 0.9s cubic-bezier(0.2, 0.7, 0.2, 1) forwards', animationDelay: '400ms' }}
        >
          <AppWindowMock />
        </div>
      </div>
    </section>
  )
}
