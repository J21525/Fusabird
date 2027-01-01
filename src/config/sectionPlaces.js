import { localized, t } from '../i18n/index.js';

// Where the sections of a page go: the menu that changes what the page shows
export const PLACES = ['top', 'bottom', 'left', 'right'];

export const PLACE_OPTIONS = localized(() => [
  { value: 'original', label: t('Original') },
  { value: 'top', label: t('Top') },
  { value: 'bottom', label: t('Bottom') },
  { value: 'left', label: t('Left') },
  { value: 'right', label: t('Right') },
]);

// Pages with sections. original: where they go if nothing is chosen
export const SECTION_PAGES = localized(() => [
  { id: 'home', label: t('Home'), description: t('Genres'), original: 'top' },
  { id: 'search', label: t('Search'), description: t('Songs, albums, artists and playlists'), original: 'top' },
  { id: 'album', label: t('Album'), description: t('Genres, record label and links'), original: 'right' },
  { id: 'artist', label: t('Artist'), description: t('Music, videos, photos and about'), original: 'top' },
  { id: 'activity', label: t('User Activity'), description: t('Recent activity and statistics'), original: 'top' },
  { id: 'wrapped', label: t('Wrapped'), description: t('Periods'), original: 'top' },
  { id: 'nowPlaying', label: t('Now playing'), description: t('Queue, lyrics and the other views'), original: 'bottom' },
  { id: 'settings', label: t('Settings'), description: t('This menu'), original: 'left' },
  { id: 'admin', label: t('Administration'), description: t('Users, library and server'), original: 'left', isAdminOnly: true },
]);

// The settings may come from another version, so what isn't a known place is ignored
export const getSectionPlace = ({ sectionPlace, sectionsByPage, pagePlaces }, pageId) => {
  const own = sectionsByPage ? pagePlaces[pageId] : undefined;
  const chosen = own === 'original' || PLACES.includes(own) ? own : sectionPlace;
  return PLACES.includes(chosen) ? chosen : SECTION_PAGES.find((page) => page.id === pageId).original;
};
