import { describe, it, expect } from 'vitest'
import { validateAvatar, AVATAR_MAX_BYTES } from './avatar'

describe('validateAvatar', () => {
  it('accepts a PNG file under the size cap', () => {
    const result = validateAvatar({ size: 100_000, ext: '.png' })
    expect(result).toEqual({ ok: true })
  })

  it('accepts a JPG file under the size cap', () => {
    const result = validateAvatar({ size: 500_000, ext: '.jpg' })
    expect(result).toEqual({ ok: true })
  })

  it('accepts a JPEG file under the size cap', () => {
    const result = validateAvatar({ size: 512, ext: '.jpeg' })
    expect(result).toEqual({ ok: true })
  })

  it('accepts a GIF file under the size cap', () => {
    const result = validateAvatar({ size: 1, ext: '.gif' })
    expect(result).toEqual({ ok: true })
  })

  it('accepts a WebP file under the size cap', () => {
    const result = validateAvatar({ size: AVATAR_MAX_BYTES, ext: '.webp' })
    expect(result).toEqual({ ok: true })
  })

  it('accepts extensions in any case (lowercases before comparison)', () => {
    expect(validateAvatar({ size: 100, ext: '.PNG' })).toEqual({ ok: true })
    expect(validateAvatar({ size: 100, ext: '.Jpg' })).toEqual({ ok: true })
  })

  it('rejects a file that exceeds 1 MB', () => {
    const result = validateAvatar({ size: AVATAR_MAX_BYTES + 1, ext: '.png' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toMatch(/too large/i)
  })

  it('rejects exactly 0-byte oversized boundary — 1 MB + 1 byte is rejected, 1 MB is accepted', () => {
    expect(validateAvatar({ size: AVATAR_MAX_BYTES, ext: '.png' }).ok).toBe(true)
    expect(validateAvatar({ size: AVATAR_MAX_BYTES + 1, ext: '.png' }).ok).toBe(false)
  })

  it('rejects a disallowed extension (.bmp)', () => {
    const result = validateAvatar({ size: 100, ext: '.bmp' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toMatch(/not allowed/i)
  })

  it('rejects a disallowed extension (.svg)', () => {
    const result = validateAvatar({ size: 100, ext: '.svg' })
    expect(result.ok).toBe(false)
  })

  it('rejects a disallowed extension (.tiff)', () => {
    const result = validateAvatar({ size: 100, ext: '.tiff' })
    expect(result.ok).toBe(false)
  })

  it('rejects an empty extension string', () => {
    const result = validateAvatar({ size: 100, ext: '' })
    expect(result.ok).toBe(false)
  })
})
