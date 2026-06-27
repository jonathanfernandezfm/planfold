import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// If deploying to a project subpath (e.g. GitHub Pages /<repo>/), set `base`.
// Default '/' is correct for Vercel/Netlify/root domains.
export default defineConfig({
  plugins: [react(), tailwindcss()]
})
