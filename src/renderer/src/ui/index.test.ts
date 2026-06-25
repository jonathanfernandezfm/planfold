import { describe, it, expect } from 'vitest'
import {
  cn,
  Button,
  DropdownMenu,
  DropdownMenuItem,
  ContextMenu,
  Dialog,
  TooltipProvider
} from '@ui'

describe('ui barrel', () => {
  it('re-exports the public components and helpers via the @ui alias', () => {
    expect(cn('a', 'b')).toBe('a b')
    expect(Button).toBeDefined()
    expect(DropdownMenu).toBeDefined()
    expect(DropdownMenuItem).toBeDefined()
    expect(ContextMenu).toBeDefined()
    expect(Dialog).toBeDefined()
    expect(TooltipProvider).toBeDefined()
  })
})
