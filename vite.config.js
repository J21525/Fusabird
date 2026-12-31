import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import packageInfo from './package.json' with { type: 'json' }

// Fusabird server used during development
const server = process.env.FUSABIRD_URL ?? 'http://localhost:5068'

// The cache of the React compiler, aware of the language (see the file)
const compilerRuntime = fileURLToPath(new URL('./src/i18n/compilerRuntime.js', import.meta.url)).replaceAll('\\', '/')
const localizedCompiler = {
  name: 'localized-compiler',
  enforce: 'pre',
  resolveId: (source, importer) =>
    source === 'react/compiler-runtime' && !importer?.replaceAll('\\', '/').includes('compilerRuntime.js') ? compilerRuntime : null,
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(packageInfo.version) },
  plugins: [
    localizedCompiler,
    react(),
    babel({ presets: [reactCompilerPreset()] }),
  ],
  server: {
    proxy: Object.fromEntries(['/api', '/auth', '/rest', '/music-videos'].map((path) => [path, server])),
  },
})
