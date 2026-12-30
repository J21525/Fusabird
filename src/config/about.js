export const REPOSITORY_URL = 'https://github.com/J21525/Fusabird';
export const LATEST_RELEASE_API = 'https://api.github.com/repos/J21525/Fusabird/releases/latest';

// Version this web client was built from (see vite.config.js)
export const CLIENT_VERSION = __APP_VERSION__;

export const CREDITS = [
  { name: 'React, React Router, TanStack Query and Vite', role: 'Web client' },
  { name: 'Rust, Axum, Tokio and Tower', role: 'Server' },
  { name: 'SQLite', role: 'Database' },
  { name: 'FFmpeg', role: 'Audio conversion' },
  { name: 'Lofty', role: 'Song tags and covers' },
  { name: 'Bricolage Grotesque, Instrument Sans and Geist Mono', role: 'Typefaces' },
  { name: 'Subsonic and OpenSubsonic', role: 'API shared with other apps' },
];
