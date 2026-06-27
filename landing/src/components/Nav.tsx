import { useState, useEffect } from 'react'

export function Nav() {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'backdrop-blur-md bg-paper/80 border-b border-line'
          : 'bg-transparent'
      }`}
    >
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        {/* Wordmark */}
        <a href="#" className="font-display text-2xl text-night-ink flex items-center gap-0.5">
          planfold
          <span className="inline-block size-1.5 rounded-full bg-accent mb-0.5 ml-0.5" />
        </a>

        {/* Center nav links — hidden on mobile */}
        <nav className="hidden md:flex items-center gap-8">
          {[
            { label: 'Workflow', href: '#workflow' },
            { label: 'Blocks', href: '#blocks' },
            { label: 'Models', href: '#models' },
            { label: 'FAQ', href: '#faq' },
          ].map(({ label, href }) => (
            <a
              key={href}
              href={href}
              className="font-sans text-sm text-ink-soft hover:text-ink transition-colors"
            >
              {label}
            </a>
          ))}
        </nav>

        {/* CTA */}
        <a
          href="#early-access"
          className="inline-flex items-center px-4 py-2 rounded-full bg-ink text-paper text-sm font-medium hover:bg-accent transition-colors duration-200"
        >
          Get early access
        </a>
      </div>
    </header>
  )
}
