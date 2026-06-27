import { describe, it, expect } from 'vitest'
import { ClaudeCliBackend } from './claude-cli-backend'
import { CodexCliBackend } from './codex-cli-backend'
import { AnthropicApiBackend } from './anthropic-api-backend'
import { CodexApiBackend } from './codex-api-backend'

describe('backend status()', () => {
  it('CLI backends report ready when the bin is installed', () => {
    const yes = () => true
    expect(new ClaudeCliBackend({ isInstalled: yes }).status()).toMatchObject({ id: 'claude-cli', ready: true })
    expect(new CodexCliBackend({ isInstalled: yes }).status()).toMatchObject({ id: 'codex-cli', ready: true })
  })
  it('CLI backends report not ready when the bin is missing', () => {
    const no = () => false
    expect(new ClaudeCliBackend({ isInstalled: no }).status()).toMatchObject({ id: 'claude-cli', ready: false })
  })
  it('API backends report ready when a key is present', async () => {
    const ready = async () => 'ready' as const
    await expect(new AnthropicApiBackend({ statusKind: ready }).status()).resolves.toMatchObject({ id: 'anthropic-api', ready: true })
    await expect(new CodexApiBackend({ statusKind: ready }).status()).resolves.toMatchObject({ id: 'codex-api', ready: true })
  })
  it('API backends report not ready when no key', async () => {
    const absent = async () => 'absent' as const
    await expect(new AnthropicApiBackend({ statusKind: absent }).status()).resolves.toMatchObject({ ready: false })
  })
  it('API backends report not ready when the stored key is corrupt', async () => {
    const corrupt = async () => 'corrupt' as const
    await expect(new AnthropicApiBackend({ statusKind: corrupt }).status()).resolves.toMatchObject({ ready: false })
    await expect(new CodexApiBackend({ statusKind: corrupt }).status()).resolves.toMatchObject({ ready: false })
  })
})
