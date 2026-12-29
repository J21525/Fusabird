import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig } from 'vite'

// MixVault server used during development
const server = process.env.MIXVAULT_URL ?? 'http://localhost:5068'

export default defineConfig({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
  ],
  server: {
    proxy: Object.fromEntries(['/api', '/auth', '/rest', '/music-videos'].map((path) => [path, server])),
  },
})
