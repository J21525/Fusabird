import { useCoverColor } from './useCoverColor.js';
import { usePlayer } from './usePlayer.js';
import { useSettings } from './useSettings.js';
import { ACCENT_OPTIONS } from '../config/nowPlayingOptions.js';
import { getAccentOnDark } from '../utils/settingsStorage.js';

// Color of the current lyrics line, the visualizer and the active buttons of now playing
export const useNowPlayingAccent = () => {
  const { currentTrack } = usePlayer();
  const { settings } = useSettings();
  const { accent } = settings.nowPlaying;
  const coverColor = useCoverColor(currentTrack?.coverUrl, accent === 'cover');
  const chosen = ACCENT_OPTIONS.find((option) => option.value === accent)?.color;
  return chosen ?? (accent === 'cover' && coverColor ? coverColor : getAccentOnDark(settings));
};
