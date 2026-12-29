// Classifies a release as 'album', 'ep' or 'single'.
// Uses the server's releaseTypes when present; otherwise it is inferred from the track count.
export const getReleaseKind = (album) => {
  const types = (album.releaseTypes ?? []).map((type) => String(type).toLowerCase());
  if (types.includes('single')) return 'single';
  if (types.includes('ep')) return 'ep';
  if (types.length > 0) return 'album';

  const count = album.songCount ?? 0;
  if (count > 0 && count <= 3) return 'single';
  if (count > 3 && count <= 6) return 'ep';
  return 'album';
};

export const isFullAlbum = (album) => getReleaseKind(album) === 'album';
export const isSmallRelease = (album) => getReleaseKind(album) !== 'album';
