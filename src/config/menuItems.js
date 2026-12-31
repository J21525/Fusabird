import { localized, t } from '../i18n/index.js';

// Side menu, in groups. A group without a title has no heading.
export const MENU_GROUPS = localized(() => [
  { id: 'start', items: [{ id: 'home', label: t('Home'), to: '/', icon: 'home' }] },
  {
    id: 'browse',
    title: t('Browse'),
    items: [
      { id: 'albums', label: t('Albums'), to: '/albums', icon: 'album' },
      { id: 'tracks', label: t('Tracks'), to: '/tracks', icon: 'music-note' },
      { id: 'artists', label: t('Artists'), to: '/artists', icon: 'artist' },
      { id: 'genres', label: t('Genres'), to: '/genres', icon: 'genre' },
    ],
  },
  {
    id: 'yours',
    title: t('Yours'),
    items: [
      { id: 'activity', label: t('User Activity'), to: '/activity', icon: 'history' },
      { id: 'favorites', label: t('Favorites'), to: '/favorites', icon: 'heart' },
      { id: 'playlists', label: t('Playlists'), to: '/playlists', icon: 'playlist' },
      { id: 'wrapped', label: t('Wrapped'), to: '/wrapped', icon: 'stats' },
    ],
  },
]);

export const ADMIN_MENU_GROUP = localized(() => ({
  id: 'server',
  title: t('Server'),
  items: [{ id: 'admin', label: t('Administration'), to: '/admin', icon: 'server' }],
}));
