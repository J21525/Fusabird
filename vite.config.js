import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig } from 'vite'
import packageInfo from './package.json' with { type: 'json' }

// Fusabird server used during development
const server = process.env.FUSABIRD_URL ?? 'http://localhost:5068'

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(packageInfo.version) },
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
  ],
  server: {
    proxy: Object.fromEntries(['/api', '/auth', '/rest', '/music-videos'].map((path) => [path, server])),
  },
})
