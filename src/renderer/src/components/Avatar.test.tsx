import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Avatar, initialsOf } from './Avatar'

describe('initialsOf', () => {
  it('returns empty for a blank name', () => {
    expect(initialsOf('')).toBe('')
    expect(initialsOf('   ')).toBe('')
  })

  it('uses the first letter of a single word', () => {
    expect(initialsOf('Fede')).toBe('F')
  })

  it('uses the first letters of the first and last word', () => {
    expect(initialsOf('Ada Lovelace')).toBe('AL')
    expect(initialsOf('Grace Brewster Murray Hopper')).toBe('GH')
  })

  it('uppercases the initials', () => {
    expect(initialsOf('ada lovelace')).toBe('AL')
  })
})

describe('Avatar', () => {
  it('renders initials derived from the name', () => {
    render(<Avatar name="Ada Lovelace" color="#5b53e0" />)
    expect(screen.getByText('AL')).toBeInTheDocument()
  })

  it('renders the fallback user icon when the name is empty', () => {
    const { container } = render(<Avatar name="" color="#5b53e0" />)
    // No initials text node rendered.
    expect(container.querySelector('svg')).toBeInTheDocument()
    expect(container).not.toHaveTextContent('A')
  })

  it('applies the color as the background', () => {
    const { container } = render(<Avatar name="Ada Lovelace" color="#4ca06a" />)
    const circle = container.firstElementChild as HTMLElement
    expect(circle.style.backgroundColor).toBe('rgb(76, 160, 106)')
  })
})
