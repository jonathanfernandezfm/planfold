import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { promises as fs } from 'fs'
import { appendFeedback, readFeedback, feedbackPath } from './feedback'

let dir: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'planfold-feedback-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('feedback', () => {
  it('creates feedback.json with one entry in a fresh dir', async () => {
    await appendFeedback(dir, { category: 'bug', message: 'Something is broken' })
    const list = await readFeedback(dir)
    expect(list).toHaveLength(1)
    expect(list[0].category).toBe('bug')
    expect(list[0].message).toBe('Something is broken')
    expect(list[0].createdAt).toBeDefined()
  })

  it('accumulates a second append', async () => {
    await appendFeedback(dir, { category: 'idea', message: 'First idea' })
    await appendFeedback(dir, { category: 'other', message: 'Second thought' })
    const list = await readFeedback(dir)
    expect(list).toHaveLength(2)
    expect(list[0].message).toBe('First idea')
    expect(list[1].message).toBe('Second thought')
  })

  it('throws on empty message', async () => {
    await expect(appendFeedback(dir, { category: 'bug', message: '' })).rejects.toThrow(
      'Feedback message is empty'
    )
  })

  it('throws on whitespace-only message', async () => {
    await expect(appendFeedback(dir, { category: 'bug', message: '   ' })).rejects.toThrow(
      'Feedback message is empty'
    )
  })

  it('coerces unknown category to "other"', async () => {
    await appendFeedback(dir, {
      category: 'unknown' as 'bug' | 'idea' | 'other',
      message: 'Test message'
    })
    const list = await readFeedback(dir)
    expect(list[0].category).toBe('other')
  })

  it('uses the injected now() for createdAt', async () => {
    const fakeNow = '2024-01-01T00:00:00.000Z'
    await appendFeedback(dir, { category: 'idea', message: 'Time test' }, () => fakeNow)
    const list = await readFeedback(dir)
    expect(list[0].createdAt).toBe(fakeNow)
  })

  it('returns empty array when feedback.json does not exist', async () => {
    const list = await readFeedback(dir)
    expect(list).toEqual([])
  })

  it('returns empty array when feedback.json contains invalid JSON', async () => {
    await fs.writeFile(feedbackPath(dir), 'not-json', 'utf8')
    const list = await readFeedback(dir)
    expect(list).toEqual([])
  })

  it('persists appVersion', async () => {
    await appendFeedback(dir, { category: 'bug', message: 'With version', appVersion: '1.2.3' })
    const list = await readFeedback(dir)
    expect(list[0].appVersion).toBe('1.2.3')
  })
})
