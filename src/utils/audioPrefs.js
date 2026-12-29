import { DEFAULT_AUDIO_PREFS } from '../config/audioOptions.js';
import { AUDIO_KEY, readAccountJson, writeAccountJson } from './accountStorage.js';
import { markUnsaved } from './unsavedChanges.js';

// Speed and equalizer are stored per account, like the rest of the settings
export const readAudioPrefs = () => {
  const stored = readAccountJson(AUDIO_KEY);
  if (!stored || typeof stored !== 'object') return { ...DEFAULT_AUDIO_PREFS };
  const gains =
    Array.isArray(stored.eqGains) && stored.eqGains.length === DEFAULT_AUDIO_PREFS.eqGains.length
      ? stored.eqGains
      : DEFAULT_AUDIO_PREFS.eqGains;
  return { ...DEFAULT_AUDIO_PREFS, ...stored, eqGains: gains };
};

export const saveAudioPrefs = (prefs) => {
  if (JSON.stringify(prefs) === JSON.stringify(readAudioPrefs())) return;
  writeAccountJson(AUDIO_KEY, prefs);
  markUnsaved(['audio']);
};
