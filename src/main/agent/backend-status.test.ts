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
    const yes = async () => true
    await expect(new AnthropicApiBackend({ hasKey: yes }).status()).resolves.toMatchObject({ id: 'anthropic-api', ready: true })
    await expect(new CodexApiBackend({ hasKey: yes }).status()).resolves.toMatchObject({ id: 'codex-api', ready: true })
  })
  it('API backends report not ready when no key', async () => {
    const no = async () => false
    await expect(new AnthropicApiBackend({ hasKey: no }).status()).resolves.toMatchObject({ ready: false })
  })
})
