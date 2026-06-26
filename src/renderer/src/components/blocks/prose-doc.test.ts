// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { Editor } from '@tiptap/core'
import { buildProseExtensions, markdownToProse, proseToMarkdown } from './prose-doc'

function roundTrip(markdown: string): string {
  const editor = new Editor({
    extensions: buildProseExtensions(),
    content: markdownToProse(markdown)
  })
  const out = proseToMarkdown(editor)
  editor.destroy()
  return out
}

describe('prose-doc markdown round-trip', () => {
  it('round-trips an H1 and H2 heading', () => {
    const out = roundTrip('# Title\n\n## Subtitle')
    expect(out).toMatch(/^#\s+Title/m)
    expect(out).toMatch(/^##\s+Subtitle/m)
  })

  it('round-trips bullet and ordered lists', () => {
    const md = '- one\n- two\n\n1. first\n2. second'
    const out = roundTrip(md)
    expect(out).toMatch(/^-\s+one/m)
    expect(out).toMatch(/^-\s+two/m)
    expect(out).toMatch(/^1\.\s+first/m)
    expect(out).toMatch(/^2\.\s+second/m)
  })

  it('round-trips a blockquote', () => {
    const out = roundTrip('> quoted')
    expect(out).toMatch(/^>\s+quoted/m)
  })

  it('round-trips a fenced code block', () => {
    const out = roundTrip('```\nconst x = 1\n```')
    expect(out).toContain('```')
    expect(out).toContain('const x = 1')
  })

  it('round-trips inline bold, italic, code, and strike', () => {
    const out = roundTrip('**bold** *italic* `code` ~~strike~~')
    expect(out).toContain('**bold**')
    expect(out).toContain('*italic*')
    expect(out).toContain('`code`')
    expect(out).toContain('~~strike~~')
  })

  it('round-trips a GFM pipe table intact', () => {
    const md = '| h1 | h2 |\n| --- | --- |\n| a | b |'
    const out = roundTrip(md)
    expect(out).toContain('h1')
    expect(out).toContain('h2')
    expect(out).toMatch(/\|[\s-]+\|/) // separator row
    expect(out).toMatch(/a/)
    expect(out).toMatch(/b/)
  })

  it('round-trips content set via setContent without dropping it', () => {
    const editor = new Editor({ extensions: buildProseExtensions() })
    editor.commands.setContent(markdownToProse('# Hello\n\nworld'))
    const out = proseToMarkdown(editor)
    editor.destroy()
    expect(out).toMatch(/^#\s+Hello/m)
    expect(out).toContain('world')
  })
})
