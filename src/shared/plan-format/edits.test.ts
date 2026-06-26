import { describe, it, expect } from 'vitest'
import { parseEdits, applyEdits, resolveEdit, editProtocolSpec, EDIT_MARKERS } from './edits'

const block = (search: string, replace: string): string =>
  [EDIT_MARKERS.head, search, EDIT_MARKERS.divider, replace, EDIT_MARKERS.tail].join('\n')

describe('parseEdits', () => {
  it('parses a single SEARCH/REPLACE block', () => {
    const ops = parseEdits(block('old text', 'new text'))
    expect(ops).toEqual([{ search: 'old text', replace: 'new text' }])
  })

  it('parses multiple blocks in order', () => {
    const ops = parseEdits([block('a', 'A'), block('b', 'B')].join('\n'))
    expect(ops).toEqual([
      { search: 'a', replace: 'A' },
      { search: 'b', replace: 'B' }
    ])
  })

  it('parses an empty-SEARCH (append) block', () => {
    const ops = parseEdits(block('', 'appended content'))
    expect(ops).toEqual([{ search: '', replace: 'appended content' }])
  })

  it('ignores prose surrounding the blocks', () => {
    const text = [
      'Here is the change I will make:',
      block('foo', 'bar'),
      'That should do it.'
    ].join('\n')
    expect(parseEdits(text)).toEqual([{ search: 'foo', replace: 'bar' }])
  })

  it('returns [] for plain prose with no blocks', () => {
    expect(parseEdits('I cannot find anything to change here.')).toEqual([])
  })

  it('drops an incomplete block at EOF', () => {
    const text = [EDIT_MARKERS.head, 'searching', EDIT_MARKERS.divider, 'replacing'].join('\n')
    expect(parseEdits(text)).toEqual([])
  })

  it('tolerates CRLF line endings', () => {
    const text = block('old', 'new').replace(/\n/g, '\r\n')
    expect(parseEdits(text)).toEqual([{ search: 'old', replace: 'new' }])
  })

  it('preserves multi-line search and replace bodies', () => {
    const ops = parseEdits(block('line one\nline two', 'changed one\nchanged two'))
    expect(ops).toEqual([
      { search: 'line one\nline two', replace: 'changed one\nchanged two' }
    ])
  })
})

describe('applyEdits', () => {
  it('splices a single replace and leaves the rest byte-identical', () => {
    const base = 'Alpha\nBeta\nGamma\n'
    const { result, failed } = applyEdits(base, [{ search: 'Beta', replace: 'Delta' }])
    expect(result).toBe('Alpha\nDelta\nGamma\n')
    expect(failed).toEqual([])
  })

  it('replaces only the first occurrence', () => {
    const base = 'x x x'
    const { result } = applyEdits(base, [{ search: 'x', replace: 'y' }])
    expect(result).toBe('y x x')
  })

  it('appends an empty-SEARCH block with a blank-line separator', () => {
    const base = '# Title\n\nbody'
    const { result, failed } = applyEdits(base, [{ search: '', replace: 'new section' }])
    expect(result).toBe('# Title\n\nbody\n\nnew section\n')
    expect(failed).toEqual([])
  })

  it('applies multiple ops in order', () => {
    const base = 'one two three'
    const { result, failed } = applyEdits(base, [
      { search: 'one', replace: '1' },
      { search: 'three', replace: '3' }
    ])
    expect(result).toBe('1 two 3')
    expect(failed).toEqual([])
  })

  it('reports a not-found op as failed and leaves base unchanged', () => {
    const base = 'hello world'
    const op = { search: 'missing', replace: 'x' }
    const { result, failed } = applyEdits(base, [op])
    expect(result).toBe('hello world')
    expect(failed).toEqual([op])
  })

  it('matches an \\n SEARCH against a CRLF base via normalized retry', () => {
    const base = 'Alpha\r\nBeta\r\nGamma\r\n'
    const { result, failed } = applyEdits(base, [{ search: 'Alpha\nBeta', replace: 'X\nY' }])
    expect(failed).toEqual([])
    expect(result).toContain('X\nY')
    expect(result).toContain('Gamma')
  })
})

describe('resolveEdit', () => {
  it('returns ok with the spliced result on success', () => {
    const base = 'Alpha\nBeta\nGamma\n'
    const out = resolveEdit(base, block('Beta', 'Delta'))
    expect(out).toEqual({ ok: true, result: 'Alpha\nDelta\nGamma\n' })
  })

  it('returns not-ok when a SEARCH is not present', () => {
    const base = 'Alpha\nBeta\n'
    expect(resolveEdit(base, block('Nope', 'X'))).toEqual({ ok: false })
  })

  it('returns not-ok when zero blocks are parsed (plain prose)', () => {
    const base = 'Alpha\nBeta\n'
    expect(resolveEdit(base, 'Sorry, I have no edits.')).toEqual({ ok: false })
  })
})

describe('editProtocolSpec', () => {
  it('documents the markers so the prompt and parser stay in sync', () => {
    const spec = editProtocolSpec()
    expect(spec).toContain(EDIT_MARKERS.head)
    expect(spec).toContain(EDIT_MARKERS.divider)
    expect(spec).toContain(EDIT_MARKERS.tail)
  })
})
