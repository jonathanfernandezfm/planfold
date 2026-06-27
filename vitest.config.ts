import { resolve } from 'path'
import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'src/shared'),
      '@ui': resolve(__dirname, 'src/renderer/src/ui')
    }
  },
  test: {
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    environmentMatchGlobs: [['**/*.tsx', 'jsdom']],
    exclude: [...configDefaults.exclude, '.claude/**', 'tests/e2e/**', 'backend/**']
  }
})
