import { useEffect, useRef, useState } from 'react';
import Text from '../Atoms/generalText.jsx';
import Button from '../Atoms/generalbutton.jsx';
import Toggle from '../Atoms/generalToggle.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import SettingRow from '../Molecules/SettingRow.jsx';
import SegmentedControl from '../Molecules/SegmentedControl.jsx';
import TabPanel from '../Molecules/TabPanel.jsx';
import ThemeOption from '../Molecules/ThemeOption.jsx';
import ColorPicker from '../Molecules/ColorPicker.jsx';
import ChoiceSelect from '../Molecules/ChoiceSelect.jsx';
import WallpaperPicker from '../Molecules/WallpaperPicker.jsx';
import AccountTransfer from './AccountTransfer.jsx';
import ChangePassword from './ChangePassword.jsx';
import ProfileInfoEditor from './ProfileInfoEditor.jsx';
import {
  ACCENT_PRESETS,
  BACKGROUND_PRESETS,
  CARD_SIZE_OPTIONS,
  COVER_SHAPE_OPTIONS,
  DENSITY_OPTIONS,
  FONT_OPTIONS,
  LIST_STYLE_OPTIONS,
  MOTION_OPTIONS,
  PLAYER_STYLE_OPTIONS,
  RADIUS_OPTIONS,
  TEXT_SIZE_OPTIONS,
  THEME_OPTIONS,
} from '../../config/settingsOptions.js';
import { VIDEO_LOAD_OPTIONS, VIDEO_QUALITY_OPTIONS, VIDEO_SIZE_OPTIONS } from '../../config/musicVideos.js';
import { SHORTCUTS, bindingLabel } from '../../config/shortcuts.js';
import { TRANSCODE_BITRATES, TRANSCODE_FILE_TYPES, TRANSCODE_FORMATS } from '../../config/transcodingOptions.js';
import { changeThemeFrom } from '../../utils/themeTransition.js';
import { profileName } from '../../utils/profileStorage.js';
import { isAppDbPersistent } from '../../services/appDb.js';
import { useSettings } from '../../hooks/useSettings.js';
import { useDialogFocus } from '../../hooks/useDialogFocus.js';
import { useUi } from '../../hooks/useUi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useHasVault } from '../../hooks/useHasVault.js';
import { useReloadData } from '../../hooks/useReloadData.js';
import '../Organisms/SettingsDialog.css';

const TABS = [
  { value: 'account', label: 'Account' },
  { value: 'appearance', label: 'Appearance' },
  { value: 'text', label: 'Text' },
  { value: 'styles', label: 'Styles' },
  { value: 'playback', label: 'Playback' },
  { value: 'video', label: 'Video' },
  { value: 'data', label: 'Data' },
];

const OLED_THEMES = new Intl.ListFormat('en').format(THEME_OPTIONS.filter((theme) => theme.hasOled).map((theme) => theme.label));

// Tabbed settings dialog. Changes apply immediately and are saved for the account.
function SettingsDialog() {
  const { isSettingsOpen, closeSettings } = useUi();
  const { settings, updateSetting, resetSettings, updateTranscoding, updateTranscodingType } = useSettings();
  const [tab, setTab] = useState('account');
  const dialogRef = useRef(null);
  useDialogFocus(dialogRef, isSettingsOpen);
  const { clearStoredData } = useReloadData();
  const { activeProfile, isGuest, signOut, removeVault } = useAuth();
  const currentTheme = THEME_OPTIONS.find((theme) => theme.value === settings.theme);
  const hasPasscode = useHasVault(activeProfile?.accountId);

  useEffect(() => {
    if (!isSettingsOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') closeSettings();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isSettingsOpen, closeSettings]);

  if (!isSettingsOpen) return null;

  return (
    <div className="dialog-backdrop" onClick={closeSettings}>
      <div
        className="dialog"
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="dialog-header">
          <h2 id="settings-title" className="title-section">
            Settings
          </h2>
          <IconButton icon="close" label="Close settings" onClick={closeSettings} />
        </div>

        <div className="dialog-tabs">
          <SegmentedControl label="Settings sections" options={TABS} value={tab} onChange={setTab} />
        </div>

        <TabPanel className="dialog-body" value={tab} options={TABS}>
          {tab === 'account' && (
            <section className="dialog-section">
              <Text text="Account" variant="song" />
              <SettingRow
                title={activeProfile ? profileName(activeProfile) : 'Account'}
                description={
                  isGuest
                    ? 'Guest session. It is shared by everyone who visits, so its settings only stay in this browser.'
                    : 'Your profile, settings and photos are kept on the server, so you will find them on every device.'
                }
              >
                <Button text="Sign out" variant="secondary" icon="logout" onClick={signOut} />
              </SettingRow>

              {!isGuest && <ChangePassword />}

              {!isGuest && hasPasscode && (
                <SettingRow title="Quick-access passcode" description="Your password is stored encrypted on this device.">
                  <Button text="Remove" variant="secondary" icon="lock" onClick={() => removeVault(activeProfile.accountId)} />
                </SettingRow>
              )}

              {!isGuest && (
                <>
                  <Text text="Profile information" variant="song" />
                  <ProfileInfoEditor key={activeProfile.accountId} />
                </>
              )}

              <Text
                text={
                  isAppDbPersistent()
                    ? "Your profile and listening history are on the server. This browser keeps a copy in its local database."
                    : "Your profile and listening history are on the server. This browser doesn't allow local databases, so its copy is saved in basic mode."
                }
              />
            </section>
          )}

          {tab === 'appearance' && (
            <section className="dialog-section">
              <Text text="Colors" variant="song" />

              <div className="dialog-themes" role="radiogroup" aria-label="Color palette">
                {THEME_OPTIONS.map((theme) => (
                  <ThemeOption
                    key={theme.value}
                    label={theme.label}
                    colors={theme.colors}
                    isSelected={settings.theme === theme.value}
                    onSelect={(event) => changeThemeFrom(event.currentTarget, () => updateSetting('theme', theme.value))}
                  />
                ))}
              </div>

              <SettingRow
                title="OLED black"
                description={
                  currentTheme?.hasOled
                    ? 'A true black background, which turns those pixels off on OLED screens and has more contrast.'
                    : `Only for the dark themes: ${OLED_THEMES}.`
                }
              >
                <Toggle
                  label="OLED black"
                  checked={settings.oled && Boolean(currentTheme?.hasOled)}
                  disabled={!currentTheme?.hasOled}
                  onChange={(value, event) => changeThemeFrom(event.currentTarget, () => updateSetting('oled', value))}
                />
              </SettingRow>

              <SettingRow title="Accent color" description="Buttons, progress bars and highlights.">
                <ColorPicker value={settings.accent} presets={ACCENT_PRESETS} onChange={(value) => updateSetting('accent', value)} />
              </SettingRow>

              <SettingRow title="Background color" description="Light backgrounds switch the text to dark automatically.">
                <ColorPicker value={settings.bgColor} presets={BACKGROUND_PRESETS} onChange={(value) => updateSetting('bgColor', value)} />
              </SettingRow>

              <Text text="Wallpaper" variant="song" />
              <WallpaperPicker
                accountId={activeProfile.accountId}
                value={settings.wallpaper}
                onChange={(value) => {
                  updateSetting('wallpaper', value);
                  updateSetting('wallpaperRev', settings.wallpaperRev + 1);
                }}
              />

              <Text text="Sizes" variant="song" />
              <SettingRow title="Text size" description="Applies to the whole app.">
                <SegmentedControl label="Text size" options={TEXT_SIZE_OPTIONS} value={settings.textSize} onChange={(value) => updateSetting('textSize', value)} />
              </SettingRow>
              <SettingRow title="List size" description="Height of rows and their covers.">
                <SegmentedControl label="List size" options={DENSITY_OPTIONS} value={settings.density} onChange={(value) => updateSetting('density', value)} />
              </SettingRow>
              <SettingRow title="Card size" description="Albums, artists and carousels.">
                <SegmentedControl label="Card size" options={CARD_SIZE_OPTIONS} value={settings.cardSize} onChange={(value) => updateSetting('cardSize', value)} />
              </SettingRow>
            </section>
          )}

          {tab === 'text' && (
            <section className="dialog-section">
              <Text text="Fonts by area" variant="song" />
              <SettingRow title="General text" description="Menus, lists and most of the interface.">
                <ChoiceSelect label="General font" options={FONT_OPTIONS} value={settings.fontBody} onChange={(value) => updateSetting('fontBody', value)} />
              </SettingRow>
              <SettingRow title="Headings" description="Section headings and the now-playing title.">
                <ChoiceSelect label="Heading font" options={FONT_OPTIONS} value={settings.fontHeading} onChange={(value) => updateSetting('fontHeading', value)} />
              </SettingRow>
              <SettingRow title="Player bar" description="Song name and controls.">
                <ChoiceSelect label="Player bar font" options={FONT_OPTIONS} value={settings.fontPlayer} onChange={(value) => updateSetting('fontPlayer', value)} />
              </SettingRow>
              <SettingRow title="Lyrics" description="Synced song lyrics.">
                <ChoiceSelect label="Lyrics font" options={FONT_OPTIONS} value={settings.fontLyrics} onChange={(value) => updateSetting('fontLyrics', value)} />
              </SettingRow>
            </section>
          )}

          {tab === 'styles' && (
            <section className="dialog-section">
              <Text text="Styles" variant="song" />
              <SettingRow title="Player bar" description="Shape and look of the bottom bar.">
                <ChoiceSelect label="Player bar style" options={PLAYER_STYLE_OPTIONS} value={settings.playerStyle} onChange={(value) => updateSetting('playerStyle', value)} />
              </SettingRow>
              <SettingRow title="Song lists" description="How rows are drawn.">
                <ChoiceSelect label="List style" options={LIST_STYLE_OPTIONS} value={settings.listStyle} onChange={(value) => updateSetting('listStyle', value)} />
              </SettingRow>
              <SettingRow title="Cover shape" description="Songs, queue and album cards.">
                <SegmentedControl label="Cover shape" options={COVER_SHAPE_OPTIONS} value={settings.coverShape} onChange={(value) => updateSetting('coverShape', value)} />
              </SettingRow>
              <SettingRow title="Panel corners" description="Dialogs, cards and panels.">
                <SegmentedControl label="Corners" options={RADIUS_OPTIONS} value={settings.radius} onChange={(value) => updateSetting('radius', value)} />
              </SettingRow>
              <SettingRow title="Animations" description="Reducing them helps on slower devices or if motion makes you dizzy.">
                <SegmentedControl label="Animations" options={MOTION_OPTIONS} value={settings.motion} onChange={(value) => updateSetting('motion', value)} />
              </SettingRow>
            </section>
          )}

          {tab === 'playback' && (
            <>
              <section className="dialog-section">
                <Text text="Playback" variant="song" />
                <SettingRow title="Autoplay" description="When the queue ends, continue with random songs from your library.">
                  <Toggle label="Autoplay" checked={settings.autoQueue} onChange={(value) => updateSetting('autoQueue', value)} />
                </SettingRow>
              </section>

              <section className="dialog-section">
                <Text text="Keyboard shortcuts" variant="song" />
                <Text text="Available everywhere except while typing in a field. Hover over a button to see its shortcut." />
                <ul className="shortcut-list">
                  {Object.values(SHORTCUTS).map((shortcut) => (
                    <li key={shortcut.name}>
                      <span>{shortcut.name}</span>
                      <kbd>{shortcut.bindings.map(bindingLabel).join(' · ')}</kbd>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="dialog-section">
                <Text text="Transcoding" variant="song" />
                <SettingRow
                  title="Transcode audio"
                  description="The server converts music to a lighter format before sending it: less data in exchange for some quality. Applies from the next song."
                >
                  <Toggle label="Transcode audio" checked={settings.transcoding.enabled} onChange={(value) => updateTranscoding('enabled', value)} />
                </SettingRow>

                {settings.transcoding.enabled && (
                  <>
                    <SettingRow title="Output format" description="Opus sounds better at lower bitrates, but not every browser can play it.">
                      <SegmentedControl label="Output format" options={TRANSCODE_FORMATS} value={settings.transcoding.format} onChange={(value) => updateTranscoding('format', value)} />
                    </SettingRow>
                    <SettingRow title="Maximum quality" description="Higher bitrate = better quality and more data.">
                      <ChoiceSelect
                        label="Maximum quality"
                        options={TRANSCODE_BITRATES}
                        value={settings.transcoding.maxBitRate}
                        onChange={(value) => updateTranscoding('maxBitRate', Number(value))}
                      />
                    </SettingRow>

                    <Text text="Only apply to these file types (others are sent as is)" />
                    {TRANSCODE_FILE_TYPES.map((type) => (
                      <SettingRow key={type.id} title={type.label} description={type.note}>
                        <Toggle
                          label={`Transcode ${type.label}`}
                          checked={Boolean(settings.transcoding.types[type.id])}
                          onChange={(value) => updateTranscodingType(type.id, value)}
                        />
                      </SettingRow>
                    ))}

                    <SettingRow title="Respect data saver" description="If the browser asks to save data, everything is transcoded regardless of file type.">
                      <Toggle label="Respect data saver" checked={settings.transcoding.respectDataSaver} onChange={(value) => updateTranscoding('respectDataSaver', value)} />
                    </SettingRow>
                  </>
                )}
              </section>
            </>
          )}

          {tab === 'video' && (
            <section className="dialog-section">
              <Text text="Music videos" variant="song" />
              <SettingRow
                title="Show music videos"
                description="If the MusicVideos folder has a video for the song, it replaces the cover (muted: the audio is still the song's). Turn it off to just listen."
              >
                <Toggle label="Show music videos" checked={settings.musicVideos} onChange={(value) => updateSetting('musicVideos', value)} />
              </SettingRow>
              <SettingRow
                title="Video size"
                description="Size in the left column of the now-playing screen. For a larger picture, use the video icon in the view bar."
              >
                <SegmentedControl label="Video size" options={VIDEO_SIZE_OPTIONS} value={settings.videoSize} onChange={(value) => updateSetting('videoSize', value)} />
              </SettingRow>
              <SettingRow title="Show details with video" description="Keeps the title, artist and song details below the video.">
                <Toggle label="Show details with video" checked={settings.videoShowInfo} onChange={(value) => updateSetting('videoShowInfo', value)} />
              </SettingRow>

              <Text text="Quality and data" variant="song" />
              <SettingRow
                title="Video quality"
                description="Automatic chooses by view, screen and connection: the lightest version in the mini player and left column, and the original or 720p in the large view. Data saver always uses the lightest one. Videos without lighter versions use the original."
              >
                <SegmentedControl label="Video quality" options={VIDEO_QUALITY_OPTIONS} value={settings.videoQuality} onChange={(value) => updateSetting('videoQuality', value)} />
              </SettingRow>

              <Text text="Slow connections" variant="song" />
              <SettingRow
                title="Video loading"
                description="Automatic: on a slow connection or with data saver on, the video isn't downloaded until you press “Load video”. Manual: never loads on its own."
              >
                <SegmentedControl label="Video loading" options={VIDEO_LOAD_OPTIONS} value={settings.videoLoadMode} onChange={(value) => updateSetting('videoLoadMode', value)} />
              </SettingRow>
              <SettingRow title="Audio waits for video" description="If the video is still loading, the music pauses (12 s at most) until it can play smoothly.">
                <Toggle label="Audio waits for video" checked={settings.audioWaitsVideo} onChange={(value) => updateSetting('audioWaitsVideo', value)} />
              </SettingRow>
              <SettingRow title="Video waits for audio" description="If the music is loading, the video stops and resumes along with it.">
                <Toggle label="Video waits for audio" checked={settings.videoWaitsAudio} onChange={(value) => updateSetting('videoWaitsAudio', value)} />
              </SettingRow>
              <Text text="If the connection can't keep up with a video, a lighter version is used when there is one, except with Original. Otherwise the video pauses so it doesn't affect the audio, and you can retry it at any time." />
            </section>
          )}

          {tab === 'data' && (
            <section className="dialog-section">
              <Text text="Data" variant="song" />
              <SettingRow
                title="Use cached data"
                description="Reuses what has already been downloaded and only updates with “Reload data” or a page refresh. When off, every screen requests its data again."
              >
                <Toggle label="Use cached data" checked={settings.useCache} onChange={(value) => updateSetting('useCache', value)} />
              </SettingRow>
              <SettingRow title="Stored data" description="Discards cached data and requests what you're currently viewing again.">
                <Button text="Clear and reload" variant="secondary" icon="refresh" onClick={clearStoredData} />
              </SettingRow>

              <Text text="Backup" variant="song" />
              <AccountTransfer />
            </section>
          )}
        </TabPanel>

        <div className="dialog-footer">
          <Button text="Reset" variant="secondary" onClick={resetSettings} />
          <Button text="Done" variant="primary" onClick={closeSettings} />
        </div>
      </div>
    </div>
  );
}

export default SettingsDialog;
