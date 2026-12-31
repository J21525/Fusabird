import { useEffect, useState } from 'react';
import { SettingsContext } from './SettingsContext.js';
import { DEFAULT_SETTINGS } from '../config/settingsOptions.js';
import { DEFAULT_NOW_PLAYING } from '../config/nowPlayingOptions.js';
import {
  applySettingsToDocument,
  readStoredSettings,
  saveSettings,
} from '../utils/settingsStorage.js';

// Holds the user's settings, applies them to the page (themes, sizes) and persists them
function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(readStoredSettings);

  useEffect(() => {
    applySettingsToDocument(settings);
    saveSettings(settings);
  }, [settings]);

  const updateSetting = (key, value) => setSettings((current) => ({ ...current, [key]: value }));
  const resetSettings = () => setSettings({ ...DEFAULT_SETTINGS });

  // Several at once: { key: value }
  const updateSettings = (changes) => setSettings((current) => ({ ...current, ...changes }));

  // Now-playing settings (grouped under settings.nowPlaying)
  const updateNowPlaying = (key, value) =>
    setSettings((current) => ({ ...current, nowPlaying: { ...current.nowPlaying, [key]: value } }));
  const updateNowPlayingElement = (id, visible) =>
    setSettings((current) => ({
      ...current,
      nowPlaying: {
        ...current.nowPlaying,
        elements: { ...current.nowPlaying.elements, [id]: visible },
      },
    }));
  // Transcoding (settings.transcoding): general options and one switch per file type
  const updateTranscoding = (key, value) =>
    setSettings((current) => ({ ...current, transcoding: { ...current.transcoding, [key]: value } }));
  const updateTranscodingType = (typeId, enabled) =>
    setSettings((current) => ({
      ...current,
      transcoding: { ...current.transcoding, types: { ...current.transcoding.types, [typeId]: enabled } },
    }));
  const resetNowPlaying = () =>
    setSettings((current) => ({ ...current, nowPlaying: DEFAULT_NOW_PLAYING }));

  return (
    <SettingsContext.Provider
      value={{
        settings,
        updateSetting,
        updateSettings,
        resetSettings,
        updateNowPlaying,
        updateNowPlayingElement,
        resetNowPlaying,
        updateTranscoding,
        updateTranscodingType,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export default SettingsProvider;
