import { localized, t } from '../i18n/index.js';

export const REPOSITORY_URL = 'https://github.com/J21525/Fusabird';
export const LATEST_RELEASE_API = 'https://api.github.com/repos/J21525/Fusabird/releases/latest';

// Version this web client was built from (see vite.config.js)
export const CLIENT_VERSION = __APP_VERSION__;

export const CREDITS = localized(() => [
  { name: 'React, React Router, TanStack Query and Vite', role: t('Web client') },
  { name: 'Rust, Axum, Tokio and Tower', role: t('Server') },
  { name: 'SQLite', role: t('Database') },
  { name: 'FFmpeg', role: t('Audio conversion') },
  { name: 'Lofty', role: t('Song tags and covers') },
  { name: 'Bricolage Grotesque, Instrument Sans and Geist Mono', role: t('Typefaces') },
  { name: 'Subsonic and OpenSubsonic', role: t('API shared with other apps') },
]);
