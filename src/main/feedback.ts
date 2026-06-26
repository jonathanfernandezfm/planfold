import { promises as fs } from 'fs'
import { join } from 'path'
import type { FeedbackEntry } from '../shared/ipc'

export function feedbackPath(dir: string): string {
  return join(dir, 'feedback.json')
}

export async function readFeedback(dir: string): Promise<FeedbackEntry[]> {
  try {
    const raw = await fs.readFile(feedbackPath(dir), 'utf8')
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export async function appendFeedback(
  dir: string,
  entry: FeedbackEntry,
  now: () => string = () => new Date().toISOString()
): Promise<void> {
  const message = String(entry.message ?? '').trim()
  if (!message) throw new Error('Feedback message is empty')
  const category = entry.category === 'bug' || entry.category === 'idea' ? entry.category : 'other'
  const list = await readFeedback(dir)
  list.push({ category, message, appVersion: entry.appVersion, createdAt: now() })
  await fs.writeFile(feedbackPath(dir), JSON.stringify(list, null, 2), 'utf8')
}
