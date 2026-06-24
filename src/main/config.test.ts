import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { readVaultDir, writeVaultDir } from './config'

let dir: string
let configPath: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'planfold-config-'))
  configPath = join(dir, 'planfold.json')
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('config', () => {
  it('returns null when no config file exists', async () => {
    expect(await readVaultDir(configPath)).toBeNull()
  })

  it('persists and reads back the vault dir', async () => {
    await writeVaultDir(configPath, '/some/vault')
    expect(await readVaultDir(configPath)).toBe('/some/vault')
  })

  it('overwrites a previously stored vault dir', async () => {
    await writeVaultDir(configPath, '/first')
    await writeVaultDir(configPath, '/second')
    expect(await readVaultDir(configPath)).toBe('/second')
  })
})
