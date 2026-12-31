import './index.css'
import { initAppDb } from './services/appDb.js'
import { followLanguage } from './utils/language.js'

// Open the local database first (profiles, settings, history...), then the language, then the app.
// This way the account's theme, sizes and texts are in place before the first paint and nothing flashes.
initAppDb()
  .catch((error) => console.error('The local database could not be opened', error))
  .then(followLanguage)
  .then(() => import('./start.jsx'))
