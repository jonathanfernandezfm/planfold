import { describe, it, expect } from 'vitest'
import {
  cn,
  Primitive,
  Button,
  TextField,
  Textarea,
  DropdownMenu,
  DropdownMenuItem,
  ContextMenu,
  Popover,
  Collapsible,
  ToggleGroup,
  Checkbox,
  Dialog,
  TooltipProvider,
  Label
} from '@ui'

describe('ui barrel', () => {
  it('re-exports the public components and helpers via the @ui alias', () => {
    expect(cn('a', 'b')).toBe('a b')
    expect(Primitive.button).toBeDefined()
    expect(Button).toBeDefined()
    expect(TextField).toBeDefined()
    expect(Textarea).toBeDefined()
    expect(DropdownMenu).toBeDefined()
    expect(DropdownMenuItem).toBeDefined()
    expect(ContextMenu).toBeDefined()
    expect(Popover).toBeDefined()
    expect(Collapsible).toBeDefined()
    expect(ToggleGroup).toBeDefined()
    expect(Checkbox).toBeDefined()
    expect(Dialog).toBeDefined()
    expect(TooltipProvider).toBeDefined()
    expect(Label).toBeDefined()
  })
})
