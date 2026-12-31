import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/bricolage-grotesque/wght.css'
import '@fontsource-variable/instrument-sans/wght.css'
import '@fontsource-variable/geist-mono/wght.css'
import AppShell from './AppShell.jsx'
import AuthProvider from './context/AuthProvider.jsx'
import ErrorBoundary from './Components/Organisms/ErrorBoundary.jsx'
import { applySettingsToDocument, readStoredSettings } from './utils/settingsStorage.js'
import { installElasticScroll } from './utils/elasticScroll.js'
import { installRadioKeys } from './utils/radioKeys.js'

// The app itself. main.jsx loads this module once the local database and the language are ready.
applySettingsToDocument(readStoredSettings())
installRadioKeys()
installElasticScroll()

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
