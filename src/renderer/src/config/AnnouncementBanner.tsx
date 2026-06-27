import { useState } from 'react'
import { WarningTriangle, InfoCircle, Xmark } from 'iconoir-react'
import type { RemoteAnnouncement } from '@shared/ipc'
import { cn } from '../ui/lib/cn'

const DISMISSED_KEY_PREFIX = 'planfold.dismissed-announcement.'

function getDismissedKey(id: string): string {
  return `${DISMISSED_KEY_PREFIX}${id}`
}

function isDismissed(id: string): boolean {
  try {
    return localStorage.getItem(getDismissedKey(id)) === '1'
  } catch {
    return false
  }
}

function markDismissed(id: string): void {
  try {
    localStorage.setItem(getDismissedKey(id), '1')
  } catch {
    // ignore storage errors
  }
}

interface AnnouncementBannerProps {
  announcement: RemoteAnnouncement
}

/**
 * Dismissible announcement banner shown at the top of the workspace.
 *
 * - level "info"  → accent/neutral styling (indigo-tinted)
 * - level "warn"  → amber/doing styling
 *
 * Dismissal is persisted per announcement.id in localStorage so the banner
 * stays hidden across reloads once dismissed.
 */
export function AnnouncementBanner({ announcement }: AnnouncementBannerProps): JSX.Element | null {
  const [visible, setVisible] = useState(() => !isDismissed(announcement.id))

  if (!visible) return null

  const handleDismiss = (): void => {
    markDismissed(announcement.id)
    setVisible(false)
  }

  const isWarn = announcement.level === 'warn'
  const Icon = isWarn ? WarningTriangle : InfoCircle

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex items-start gap-3 border-b px-5 py-2.5 text-[12.5px]',
        isWarn
          ? 'border-doing/30 bg-doing-soft text-ink'
          : 'border-accent/20 bg-accent-soft text-ink'
      )}
    >
      <span className={cn('mt-px shrink-0', isWarn ? 'text-doing' : 'text-accent')} aria-hidden>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <span className="font-semibold">{announcement.title}</span>
        {announcement.body ? (
          <span className="ml-1.5 text-ink-soft">{announcement.body}</span>
        ) : null}
      </div>
      <button
        type="button"
        aria-label="Dismiss announcement"
        onClick={handleDismiss}
        className="ml-auto flex shrink-0 cursor-pointer items-center border-none bg-transparent p-0.5 text-ink-soft transition-colors hover:text-ink rounded outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Xmark className="h-4 w-4" aria-hidden />
      </button>
    </div>
  )
}
