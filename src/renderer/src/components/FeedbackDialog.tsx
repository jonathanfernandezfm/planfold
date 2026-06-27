import { useState } from 'react'
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogClose, Button, Label } from '@ui'
import type { FeedbackInput } from '@shared/ipc'

type Category = FeedbackInput['category']
type Status = 'idle' | 'submitting' | 'success' | 'error'

const CATEGORY_LABELS: Record<Category, string> = {
  bug: 'Bug report',
  idea: 'Feature idea',
  other: 'Other'
}

export function FeedbackDialog({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): JSX.Element {
  const [category, setCategory] = useState<Category>('bug')
  const [message, setMessage] = useState('')
  const [contact, setContact] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [errorMsg, setErrorMsg] = useState('')

  function resetForm(): void {
    setCategory('bug')
    setMessage('')
    setContact('')
    setStatus('idle')
    setErrorMsg('')
  }

  function handleOpenChange(next: boolean): void {
    if (!next) resetForm()
    onOpenChange(next)
  }

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    setStatus('submitting')
    setErrorMsg('')

    const input: FeedbackInput = { category, message }
    if (contact.trim()) input.contact = contact.trim()

    const result = await window.planfold.submitFeedback(input)

    if (result.ok) {
      setStatus('success')
    } else {
      setStatus('error')
      setErrorMsg(
        result.error === 'offline'
          ? 'Could not reach the server. Check your connection and try again.'
          : 'Something went wrong. Please check your input and try again.'
      )
    }
  }

  const isSubmitting = status === 'submitting'

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="w-[min(460px,calc(100vw-32px))]">
        <DialogTitle>Send feedback</DialogTitle>
        <DialogDescription>
          Your feedback goes directly to the team. No account required.
        </DialogDescription>

        {status === 'success' ? (
          <div className="mt-5 flex flex-col gap-4">
            <p className="text-[13px] text-ink">
              Thanks — sent! We appreciate you taking the time.
            </p>
            <DialogClose asChild>
              <Button type="button" variant="primary" className="self-end">Close</Button>
            </DialogClose>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="fb-category">Category</Label>
              <select
                id="fb-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as Category)}
                disabled={isSubmitting}
                className="h-9 w-full rounded-[9px] border border-line bg-code px-[11px] font-ui text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent placeholder:text-ink-soft disabled:opacity-50"
              >
                {(Object.entries(CATEGORY_LABELS) as [Category, string][]).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="fb-message">
                Message <span className="text-danger">*</span>
              </Label>
              <textarea
                id="fb-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={5000}
                required
                rows={5}
                disabled={isSubmitting}
                placeholder="Describe the bug, idea, or question…"
                className="w-full resize-none rounded-[9px] border border-line bg-code px-[11px] py-2 font-ui text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent placeholder:text-ink-soft disabled:opacity-50"
              />
              <span className="text-right text-[11px] text-ink-soft">
                {message.length} / 5000
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="fb-contact">
                Email <span className="text-ink-soft font-normal">(optional — for follow-up)</span>
              </Label>
              <input
                id="fb-contact"
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                disabled={isSubmitting}
                placeholder="you@example.com"
                className="h-9 w-full rounded-[9px] border border-line bg-code px-[11px] py-2 font-ui text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent placeholder:text-ink-soft disabled:opacity-50"
              />
            </div>

            {status === 'error' && errorMsg && (
              <p role="alert" className="text-[13px] text-danger">
                {errorMsg}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <DialogClose asChild>
                <Button type="button" variant="ghost" disabled={isSubmitting}>Cancel</Button>
              </DialogClose>
              <Button
                type="submit"
                variant="primary"
                disabled={isSubmitting || message.trim().length === 0}
              >
                {isSubmitting ? 'Sending…' : 'Send feedback'}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
