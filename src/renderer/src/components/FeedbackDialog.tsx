import { useState } from 'react'
import { Dialog, DialogContent, DialogTitle, Button, Textarea, SingleSelect } from '@ui'
import { APP_VERSION } from '../version'
import type { FeedbackEntry } from '@shared/ipc'

const CATEGORY_OPTIONS: { value: FeedbackEntry['category']; label: string }[] = [
  { value: 'bug', label: 'Bug report' },
  { value: 'idea', label: 'Feature idea' },
  { value: 'other', label: 'Other' }
]

export function FeedbackDialog({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): JSX.Element {
  const [category, setCategory] = useState<FeedbackEntry['category']>('bug')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function handleClose(o: boolean): void {
    if (!o) {
      setMessage('')
      setCategory('bug')
      setError(null)
      setSubmitting(false)
    }
    onOpenChange(o)
  }

  async function handleSend(): Promise<void> {
    setError(null)
    setSubmitting(true)
    try {
      await window.planfold.submitFeedback({ category, message, appVersion: APP_VERSION })
      setMessage('')
      setCategory('bug')
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send feedback. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="w-[min(480px,calc(100vw-32px))]">
        <DialogTitle>Send feedback</DialogTitle>
        <div className="mt-4 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-ink-soft">Category</span>
            <SingleSelect
              value={category}
              onValueChange={(v) => setCategory(v as FeedbackEntry['category'])}
              options={CATEGORY_OPTIONS}
              ariaLabel="Feedback category"
              showCheck
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-ink-soft">Message</span>
            <div className="rounded-xl border border-line bg-card px-3 py-2">
              <Textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe the issue or idea…"
                aria-label="Feedback message"
                rows={5}
              />
            </div>
          </div>
          {error && (
            <p role="alert" className="text-[13px] text-danger">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => handleClose(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={handleSend}
              disabled={message.trim().length === 0 || submitting}
            >
              {submitting ? 'Sending…' : 'Send'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
