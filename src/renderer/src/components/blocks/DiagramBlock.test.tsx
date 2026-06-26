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

  it('renders a sequence: each actor and each message text', () => {
    render(
      <DiagramBlock
        diagramKind="sequence"
        source={['Client -> API: GET /session', 'API -> DB: loadUser', 'DB --> API: user', 'API --> Client: 200 {user}'].join('\n')}
      />
    )
    expect(screen.getByText('Client')).toBeInTheDocument()
    expect(screen.getByText('API')).toBeInTheDocument()
    expect(screen.getByText('DB')).toBeInTheDocument()
    expect(screen.getByText('GET /session')).toBeInTheDocument()
    expect(screen.getByText('loadUser')).toBeInTheDocument()
    expect(screen.getByText('user')).toBeInTheDocument()
    expect(screen.getByText('200 {user}')).toBeInTheDocument()
  })

  it('marks reply messages dashed and request messages solid', () => {
    const { container } = render(
      <DiagramBlock diagramKind="sequence" source={['A -> B: ask', 'B --> A: ans'].join('\n')} />
    )
    const labels = container.querySelectorAll('.seq-msg')
    expect(labels).toHaveLength(2)
    expect(labels[0]).toHaveClass('solid')
    expect(labels[1]).toHaveClass('reply')
  })
})
