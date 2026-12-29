// Built-in profile pictures (see avatarArt.jsx).
// Any photo placed in src/assets/avatars/ is also picked up and listed under "Photos" (see that folder's README).

const ILLUSTRATED_GROUPS = [
  {
    id: 'genres',
    label: 'Music styles',
    avatars: [
      { id: 'rock', label: 'Rock', from: '#ef4444', to: '#7f1d1d' },
      { id: 'pop', label: 'Pop', from: '#f472b6', to: '#7e22ce' },
      { id: 'jazz', label: 'Jazz', from: '#f59e0b', to: '#78350f' },
      { id: 'classical', label: 'Classical', from: '#a8a29e', to: '#44403c' },
      { id: 'electronic', label: 'Electronic', from: '#06b6d4', to: '#4338ca' },
      { id: 'hiphop', label: 'Hip-hop', from: '#64748b', to: '#0f172a' },
      { id: 'latin', label: 'Latin', from: '#fb923c', to: '#be123c' },
      { id: 'country', label: 'Country', from: '#fbbf24', to: '#9a3412' },
      { id: 'metal', label: 'Metal', from: '#52525b', to: '#09090b' },
      { id: 'piano', label: 'Piano', from: '#475569', to: '#1e293b' },
    ],
  },
  {
    id: 'singers',
    label: 'Singers and performers',
    avatars: [
      { id: 'singer', label: 'Singer', from: '#d946ef', to: '#4c1d95' },
      { id: 'rockstar', label: 'Rock star', from: '#f43f5e', to: '#431407' },
      { id: 'diva', label: 'Diva', from: '#fb7185', to: '#831843' },
      { id: 'dj', label: 'DJ', from: '#22d3ee', to: '#1e1b4b' },
      { id: 'choir', label: 'Choir', from: '#a78bfa', to: '#312e81' },
    ],
  },
  {
    id: 'others',
    label: 'Objects and sound',
    avatars: [
      { id: 'headphones', label: 'Headphones', from: '#3b82f6', to: '#1e3a8a' },
      { id: 'vinyl', label: 'Vinyl', from: '#f97316', to: '#7c2d12' },
      { id: 'cassette', label: 'Cassette', from: '#14b8a6', to: '#134e4a' },
      { id: 'note', label: 'Note', from: '#10b981', to: '#064e3b' },
      { id: 'equalizer', label: 'Equalizer', from: '#8b5cf6', to: '#1e1b4b' },
      { id: 'mic', label: 'Microphone', from: '#ec4899', to: '#500724' },
      { id: 'speaker', label: 'Speaker', from: '#6366f1', to: '#0f172a' },
    ],
  },
];

// Photos in src/assets/avatars/, resolved by Vite at build time
const photoModules = import.meta.glob('../assets/avatars/*.{jpg,jpeg,png,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
});

const toLabel = (path) => {
  const name = path.split('/').pop().replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
  return name.charAt(0).toUpperCase() + name.slice(1);
};

const PHOTO_AVATARS = Object.entries(photoModules)
  .map(([path, src]) => ({ id: `photo:${path.split('/').pop()}`, label: toLabel(path), src }))
  .sort((a, b) => a.label.localeCompare(b.label));

export const AVATAR_GROUPS = [
  ...(PHOTO_AVATARS.length > 0 ? [{ id: 'photos', label: 'Photos', avatars: PHOTO_AVATARS }] : []),
  ...ILLUSTRATED_GROUPS,
];

// Reserved for the guest account; not offered in the picker
export const GUEST_AVATAR = { id: 'guest', label: 'Guest', from: '#52525b', to: '#18181b' };

const ALL_AVATARS = [...AVATAR_GROUPS.flatMap((group) => group.avatars), GUEST_AVATAR];

export const findAvatar = (avatarId) =>
  ALL_AVATARS.find((avatar) => avatar.id === avatarId) ?? ALL_AVATARS.find((avatar) => avatar.id === 'headphones');

export const isValidAvatarId = (avatarId) => ALL_AVATARS.some((avatar) => avatar.id === avatarId);
