// Side menu, in groups. A group without a title has no heading.
export const MENU_GROUPS = [
  { id: 'start', items: [{ id: 'home', label: 'Home', to: '/', icon: 'home' }] },
  {
    id: 'browse',
    title: 'Browse',
    items: [
      { id: 'albums', label: 'Albums', to: '/albums', icon: 'album' },
      { id: 'tracks', label: 'Tracks', to: '/tracks', icon: 'music-note' },
      { id: 'artists', label: 'Artists', to: '/artists', icon: 'artist' },
      { id: 'genres', label: 'Genres', to: '/genres', icon: 'genre' },
    ],
  },
  {
    id: 'yours',
    title: 'Yours',
    items: [
      { id: 'activity', label: 'User Activity', to: '/activity', icon: 'history' },
      { id: 'favorites', label: 'Favorites', to: '/favorites', icon: 'heart' },
      { id: 'playlists', label: 'Playlists', to: '/playlists', icon: 'playlist' },
      { id: 'wrapped', label: 'Wrapped', to: '/wrapped', icon: 'stats' },
    ],
  },
];

export const ADMIN_MENU_GROUP = {
  id: 'server',
  title: 'Server',
  items: [{ id: 'admin', label: 'Administration', to: '/admin', icon: 'server' }],
};
