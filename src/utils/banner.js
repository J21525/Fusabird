import { getImageUrl } from '../services/appDb.js';
import { WALLPAPERS, wallpaperToCss } from '../config/wallpapers.js';

// CSS value for a profile banner: a built-in drawing ("builtin:aurora") or an uploaded photo from the local database
export const bannerCss = (bannerId) => {
  if (!bannerId) return null;
  if (bannerId.startsWith('builtin:')) {
    const wallpaper = WALLPAPERS.find((item) => item.id === bannerId.slice(8));
    return wallpaper ? wallpaperToCss(wallpaper) : null;
  }
  const url = getImageUrl(bannerId);
  return url ? `url("${url}")` : null;
};
