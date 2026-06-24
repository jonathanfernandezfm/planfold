import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { StreamingPlanView } from './StreamingPlanView'
import type { Activity } from '@shared/agent'

const activities: Activity[] = [{ tool: 'Read', kind: 'read', detail: 'a.ts' }]

describe('StreamingPlanView', () => {
  it('renders stable prose and keeps a half-written fork in the typing tail', () => {
    const raw = '# Title\n\nintro paragraph\n\n:::fork{q="Q?"}\n- option(id=a) A'
    render(
      <StreamingPlanView raw={raw} activities={activities} status="drafting" model="m" onCancel={() => {}} />
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Title' })).toBeInTheDocument()
    // the unterminated fork is shown as raw typing-tail text, not parsed into options
    expect(screen.getByText(/:::fork\{q="Q\?"\}/)).toBeInTheDocument()
    expect(screen.getByText('a.ts')).toBeInTheDocument()
    expect(screen.getByText('Drafting plan…')).toBeInTheDocument()
  })
})
