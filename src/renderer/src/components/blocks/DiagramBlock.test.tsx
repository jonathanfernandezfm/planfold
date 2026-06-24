import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DiagramBlock } from './DiagramBlock'

describe('DiagramBlock', () => {
  it('renders one node per arrow-separated token, stripping the accent marker', () => {
    render(<DiagramBlock diagramKind="flow" source={'Router -> AuthProvider* -> useAuth()'} />)
    expect(screen.getByText('Router')).toBeInTheDocument()
    expect(screen.getByText('AuthProvider')).toBeInTheDocument()
    expect(screen.getByText('useAuth()')).toBeInTheDocument()
  })

  it('accents nodes marked with a trailing asterisk', () => {
    render(<DiagramBlock diagramKind="flow" source={'A -> B*'} />)
    expect(screen.getByText('B')).toHaveClass('acc')
  })
})
