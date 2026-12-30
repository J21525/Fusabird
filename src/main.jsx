import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/bricolage-grotesque/wght.css'
import '@fontsource-variable/instrument-sans/wght.css'
import '@fontsource-variable/geist-mono/wght.css'
import './index.css'
import AppShell from './AppShell.jsx'
import AuthProvider from './context/AuthProvider.jsx'
import ErrorBoundary from './Components/Organisms/ErrorBoundary.jsx'
import { initAppDb } from './services/appDb.js'
import { applySettingsToDocument, readStoredSettings } from './utils/settingsStorage.js'
import { installRadioKeys } from './utils/radioKeys.js'

// Open the local database first (profiles, settings, history...), then render.
// This way the account's theme and sizes are in place before the first paint and nothing flashes.
initAppDb().finally(() => {
  applySettingsToDocument(readStoredSettings())

  installRadioKeys()

  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <ErrorBoundary>
        <BrowserRouter>
          <AuthProvider>
            <AppShell />
          </AuthProvider>
        </BrowserRouter>
      </ErrorBoundary>
    </StrictMode>,
  )
})
