import type { ReactNode } from 'react'
import { useReveal } from '../hooks/useReveal'

export function Reveal({
  children,
  delay = 0,
  className = ''
}: {
  children: ReactNode
  delay?: number
  className?: string
}) {
  const ref = useReveal<HTMLDivElement>(delay)
  return (
    <div ref={ref} className={`reveal ${className}`}>
      {children}
    </div>
  )
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <span className="font-mono text-xs uppercase tracking-[0.22em] text-accent">
      {children}
    </span>
  )
}

type Status = 'todo' | 'doing' | 'done'
const PILL: Record<Status, string> = {
  todo: 'text-todo border-todo/40 bg-todo/10',
  doing: 'text-doing border-doing/40 bg-doing/10',
  done: 'text-done border-done/40 bg-done/10'
}
export function StatusPill({
  status,
  children
}: {
  status: Status
  children: ReactNode
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[0.7rem] uppercase tracking-wider ${PILL[status]}`}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  )
}
