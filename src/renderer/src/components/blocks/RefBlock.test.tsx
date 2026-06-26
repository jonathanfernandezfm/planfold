import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { RefBlock } from './RefBlock'

describe('RefBlock', () => {
  it('renders one chip per file with its path and label', () => {
    render(
      <RefBlock
        files={[
          { path: 'src/auth/session.ts', label: 'Session singleton' },
          { path: 'src/auth/useAuth.ts', label: '' }
        ]}
      />
    )
    expect(screen.getByText('src/auth/session.ts')).toBeInTheDocument()
    expect(screen.getByText('Session singleton')).toBeInTheDocument()
    expect(screen.getByText('src/auth/useAuth.ts')).toBeInTheDocument()
    expect(screen.getAllByTitle('opening files is coming soon')).toHaveLength(2)
  })

  it('renders a chip for a label-less file without a label span', () => {
    const { container } = render(<RefBlock files={[{ path: 'a.ts', label: '' }]} />)
    expect(container.querySelectorAll('.label')).toHaveLength(0)
    expect(container.querySelectorAll('.ref-chip')).toHaveLength(1)
  })
})
