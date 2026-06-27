import { useEffect, useRef } from 'react'

/**
 * Adds the `is-visible` class when the element scrolls into view, triggering
 * the CSS `reveal-up` animation. Optional delay staggers grouped children.
 */
export function useReveal<T extends HTMLElement = HTMLDivElement>(delayMs = 0) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            if (delayMs) el.style.animationDelay = `${delayMs}ms`
            el.classList.add('is-visible')
            io.unobserve(el)
          }
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -8% 0px' }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [delayMs])
  return ref
}
