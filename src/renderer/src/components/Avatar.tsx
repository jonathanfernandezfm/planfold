import type { JSX } from 'react'
import { User } from 'iconoir-react'

export interface AvatarProps {
  name?: string
  color: string
  /** Tailwind size class; defaults to a medium circle. */
  sizeClass?: string
  /** Base64 data URL of an uploaded avatar photo. When set, the image is shown instead of initials. */
  image?: string
}

/** Derive up to 2 initials from the first letters of the first/last word. */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return ''
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase()
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase()
}

export function Avatar({ name, color, sizeClass = 'h-10 w-10', image }: AvatarProps): JSX.Element {
  const initials = initialsOf(name ?? '')
  return (
    <span
      className={`inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-read font-semibold text-white ${sizeClass}`}
      style={image ? undefined : { backgroundColor: color }}
      aria-hidden
    >
      {image ? (
        <img src={image} alt="" className="h-full w-full rounded-full object-cover" />
      ) : initials ? (
        <span className="leading-none">{initials}</span>
      ) : (
        <User className="h-1/2 w-1/2" aria-hidden />
      )}
    </span>
  )
}
