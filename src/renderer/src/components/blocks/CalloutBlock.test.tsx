import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CalloutBlock } from './CalloutBlock'

describe('CalloutBlock', () => {
  it('renders the markdown body inside a kind-classed container', () => {
    const { container } = render(
      <CalloutBlock calloutKind="warning" markdown={'**Heads up:** clear the cache.'} />
    )
    expect(container.firstChild).toHaveClass('callout', 'callout-warning')
    expect(container.querySelector('.callout-body')).not.toBeNull()
    expect(screen.getByText(/clear the cache/i)).toBeInTheDocument()
  })

  it('falls back to the note class for an unknown kind', () => {
    const { container } = render(
      <CalloutBlock calloutKind="note" markdown={'Just a note.'} />
    )
    expect(container.firstChild).toHaveClass('callout', 'callout-note')
  })
})
