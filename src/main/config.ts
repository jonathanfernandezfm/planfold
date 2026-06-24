import { promises as fs } from 'fs'

interface ConfigShape {
  vaultDir?: string
}

async function readConfig(configPath: string): Promise<ConfigShape> {
  try {
    return JSON.parse(await fs.readFile(configPath, 'utf8')) as ConfigShape
  } catch {
    return {}
  }
}

async function writeConfig(configPath: string, config: ConfigShape): Promise<void> {
  await fs.writeFile(configPath, JSON.stringify(config, null, 2), 'utf8')
}

export async function readVaultDir(configPath: string): Promise<string | null> {
  return (await readConfig(configPath)).vaultDir ?? null
}

export async function writeVaultDir(configPath: string, vaultDir: string): Promise<void> {
  const config = await readConfig(configPath)
  await writeConfig(configPath, { ...config, vaultDir })
}
