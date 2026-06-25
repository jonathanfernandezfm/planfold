import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from './Collapsible'

describe('Collapsible', () => {
  it('toggles content with a controlled open value', async () => {
    const user = userEvent.setup()
    render(
      <Collapsible defaultOpen>
        <CollapsibleTrigger>Toggle</CollapsibleTrigger>
        <CollapsibleContent>Details</CollapsibleContent>
      </Collapsible>
    )
    expect(screen.getByText('Details')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Toggle' }))
    expect(screen.queryByText('Details')).not.toBeInTheDocument()
  })
})
