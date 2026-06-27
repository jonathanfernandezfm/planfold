import { useState } from 'react'
import { Bell, WarningTriangle, InfoCircle } from 'iconoir-react'
import type { RemoteAnnouncement } from '@shared/ipc'
import { Button, Popover, PopoverTrigger, PopoverContent } from '@ui'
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

interface NotificationsButtonProps {
  announcement: RemoteAnnouncement | null
}

/**
 * Bell icon button in the nav-rail bottom bar. Shows a dot indicator when
 * there is an active (non-dismissed) announcement. Opens a Radix Popover
 * with the announcement content and a "Mark as read" action.
 *
 * Reuses the same localStorage key prefix as the old AnnouncementBanner
 * (`planfold.dismissed-announcement.<id>`) so dismissed state migrates
 * automatically.
 */
export function NotificationsButton({ announcement }: NotificationsButtonProps): JSX.Element {
  const [read, setRead] = useState<boolean>(() => {
    if (!announcement) return false
    return isDismissed(announcement.id)
  })

  const hasUnread = announcement !== null && !read

  const handleMarkRead = (): void => {
    if (announcement) {
      markDismissed(announcement.id)
      setRead(true)
    }
  }

  const isWarn = announcement?.level === 'warn'
  const Icon = isWarn ? WarningTriangle : InfoCircle

  return (
    <Popover>
      <PopoverTrigger asChild>
        <div className="relative inline-flex">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-[30px] w-[30px] rounded-lg text-ink-soft hover:bg-hover hover:text-ink data-[state=open]:bg-hover data-[state=open]:text-ink"
            aria-label="Notifications"
            title="Notifications"
          >
            <Bell width={16} height={16} aria-hidden />
          </Button>
          {hasUnread && (
            <span
              aria-hidden
              className="pointer-events-none absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-accent ring-1 ring-paper"
            />
          )}
        </div>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={8}
        className="w-[280px] p-3"
      >
        {announcement ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-start gap-2.5">
              <span
                className={cn('mt-0.5 shrink-0', isWarn ? 'text-doing' : 'text-accent')}
                aria-hidden
              >
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1 text-[12.5px]">
                <span className="font-semibold text-ink">{announcement.title}</span>
                {announcement.body ? (
                  <p className="mt-0.5 text-ink-soft">{announcement.body}</p>
                ) : null}
              </div>
            </div>
            {!read && (
              <div className="flex justify-end border-t border-line pt-2">
                <button
                  type="button"
                  onClick={handleMarkRead}
                  className={cn(
                    'cursor-pointer rounded-md px-2.5 py-1 text-[11.5px] font-medium text-ink-soft',
                    'bg-transparent border-none outline-none',
                    'transition-colors hover:bg-hover hover:text-ink',
                    'focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1'
                  )}
                >
                  Mark as read
                </button>
              </div>
            )}
          </div>
        ) : (
          <p className="px-1 py-0.5 text-[12.5px] text-ink-soft">No notifications</p>
        )}
      </PopoverContent>
    </Popover>
  )
}
