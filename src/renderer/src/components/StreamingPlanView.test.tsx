import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { StreamingPlanView } from './StreamingPlanView'
import type { Activity } from '@shared/agent'

const activities: Activity[] = [{ tool: 'Read', kind: 'read', detail: 'a.ts' }]

describe('StreamingPlanView', () => {
  it('shows the fallback document (no blank) before new content streams', () => {
    render(
      <StreamingPlanView
        raw=""
        fallback={'# Existing Plan\n\nkeep me'}
        activities={activities}
        thinking=""
        status="drafting"
      />
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Existing Plan' })).toBeInTheDocument()
    expect(screen.getByText(/a\.ts/)).toBeInTheDocument()
    // status bar is no longer rendered inside the streaming view
    expect(screen.queryByText(/Drafting plan|Revising plan/)).toBeNull()
  })

  it('shows streamed content once it arrives, with half-written blocks in the typing tail', () => {
    render(
      <StreamingPlanView
        raw={'# New\n\nintro\n\n:::fork{q="Q?"}\n- option(id=a) A'}
        fallback={'# Existing Plan'}
        activities={activities}
        thinking=""
        status="drafting"
      />
    )
    expect(screen.getByRole('heading', { level: 1, name: 'New' })).toBeInTheDocument()
    expect(screen.getByText(/:::fork\{q="Q\?"\}/)).toBeInTheDocument()
    // status bar is no longer rendered inside the streaming view
    expect(screen.queryByText(/Drafting plan|Revising plan/)).toBeNull()
  })
})
