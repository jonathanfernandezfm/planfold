/** Maximum permitted avatar file size in bytes (1 MiB). */
export const AVATAR_MAX_BYTES = 1_048_576

/** File extensions accepted as avatar images (lowercase, dot-prefixed). */
export const AVATAR_ALLOWED_EXTS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp'])

export interface AvatarInput {
  /** File size in bytes. */
  size: number
  /** File extension, dot-prefixed (e.g. `.png`). Will be lowercased before comparison. */
  ext: string
}

export type AvatarValidation = { ok: true } | { ok: false; reason: string }

/**
 * Pure, unit-testable validator for an uploaded avatar file.
 * Does not touch the filesystem — receives pre-read metadata only.
 */
export function validateAvatar(input: AvatarInput): AvatarValidation {
  const ext = input.ext.toLowerCase()
  if (!AVATAR_ALLOWED_EXTS.has(ext)) {
    return { ok: false, reason: `File type "${ext}" is not allowed. Use PNG, JPG, GIF, or WebP.` }
  }
  if (input.size > AVATAR_MAX_BYTES) {
    return { ok: false, reason: `File is too large (${input.size} bytes). Maximum is 1 MB.` }
  }
  return { ok: true }
}

/** Map a lowercase extension to its MIME type. */
export function extToMime(ext: string): string {
  switch (ext.toLowerCase()) {
    case '.png':
      return 'image/png'
    case '.gif':
      return 'image/gif'
    case '.webp':
      return 'image/webp'
    default:
      return 'image/jpeg'
  }
}
