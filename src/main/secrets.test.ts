import { describe, it, expect, beforeEach, vi } from 'vitest'
import { promises as fs } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

// In-memory fake: encrypt = reversible base64 of "enc:"+value
vi.mock('electron', () => {
  const dir = join(tmpdir(), `planfold-secrets-test-${process.pid}`)
  return {
    app: { getPath: () => dir },
    safeStorage: {
      isEncryptionAvailable: () => true,
      encryptString: (s: string) => Buffer.from('enc:' + s, 'utf8'),
      decryptString: (b: Buffer) => b.toString('utf8').replace(/^enc:/, '')
    }
  }
})

import { setSecret, hasSecret, getSecret, getSecretStatus, deleteSecret } from './secrets'

const dir = join(tmpdir(), `planfold-secrets-test-${process.pid}`)

describe('secrets store', () => {
  beforeEach(async () => {
    await fs.rm(dir, { recursive: true, force: true })
    await fs.mkdir(dir, { recursive: true })
  })

  it('round-trips a secret through encryption', async () => {
    await setSecret('anthropic', 'sk-test-VALUE')
    expect(await getSecret('anthropic')).toBe('sk-test-VALUE')
  })

  it('does not persist the plaintext on disk', async () => {
    await setSecret('anthropic', 'sk-test-VALUE')
    const raw = await fs.readFile(join(dir, 'secrets.json'), 'utf8')
    expect(raw).not.toContain('sk-test-VALUE')
  })

  it('hasSecret reflects presence without returning the value', async () => {
    expect(await hasSecret('anthropic')).toBe(false)
    await setSecret('anthropic', 'sk-x')
    expect(await hasSecret('anthropic')).toBe(true)
  })

  it('deleteSecret removes the key', async () => {
    await setSecret('anthropic', 'sk-x')
    await deleteSecret('anthropic')
    expect(await hasSecret('anthropic')).toBe(false)
    expect(await getSecret('anthropic')).toBeNull()
  })

  it('getSecret returns null for an unknown id', async () => {
    expect(await getSecret('nope')).toBeNull()
  })

  it('getSecretStatus reports absent when no blob is stored', async () => {
    expect(await getSecretStatus('anthropic')).toBe('absent')
  })

  it('getSecretStatus reports ready after a secret is set', async () => {
    await setSecret('anthropic', 'sk-test-VALUE')
    expect(await getSecretStatus('anthropic')).toBe('ready')
  })

  // The electron stub at the top of this file never throws from decryptString
  // (it only strips an "enc:" prefix), so the 'corrupt' branch cannot be
  // exercised here without a new harness. Plan 170 says to .skip rather than
  // invent one.
  it.skip('getSecretStatus reports corrupt when the stored blob is undecryptable', async () => {
    await fs.writeFile(join(dir, 'secrets.json'), JSON.stringify({ anthropic: 'not-real-ciphertext' }))
    expect(await getSecretStatus('anthropic')).toBe('corrupt')
  })
})
