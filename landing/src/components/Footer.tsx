export function Footer() {
  return (
    <footer className="bg-night text-night-ink-soft border-t border-night-line py-12">
      <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row justify-between gap-6">
        {/* Left */}
        <div>
          <div className="font-display text-night-ink text-xl mb-1">planfold</div>
          <p className="text-sm">A planner for developers.</p>
        </div>
        {/* Right */}
        <div className="flex flex-col items-start sm:items-end gap-2">
          <nav className="flex flex-wrap gap-4 font-mono text-xs uppercase tracking-wider">
            {[
              { label: 'Workflow', href: '#workflow' },
              { label: 'Blocks', href: '#blocks' },
              { label: 'Models', href: '#models' },
              { label: 'FAQ', href: '#faq' },
            ].map(({ label, href }) => (
              <a
                key={href}
                href={href}
                className="hover:text-night-ink transition-colors"
              >
                {label}
              </a>
            ))}
          </nav>
          <p className="font-mono text-xs">© 2026 Planfold · v0.0.1</p>
        </div>
      </div>
    </footer>
  )
}
