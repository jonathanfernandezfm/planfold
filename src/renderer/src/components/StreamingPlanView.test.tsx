import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { StreamingPlanView } from './StreamingPlanView'
import type { Activity } from '@shared/agent'

const activities: Activity[] = [{ tool: 'Read', kind: 'read', detail: 'a.ts' }]

describe('StreamingPlanView', () => {
  it('renders stable prose, keeps a half-written fork in the typing tail, and shows inline activity', () => {
    const raw = '# Title\n\nintro\n\n:::fork{q="Q?"}\n- option(id=a) A'
    render(
      <StreamingPlanView
        raw={raw}
        activities={activities}
        thinking=""
        status="drafting"
        model="m"
        onCancel={() => {}}
      />
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Title' })).toBeInTheDocument()
    expect(screen.getByText(/:::fork\{q="Q\?"\}/)).toBeInTheDocument()
    expect(screen.getByText(/a\.ts/)).toBeInTheDocument()
  })
})
