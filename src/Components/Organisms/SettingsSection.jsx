import Text from '../Atoms/generalText.jsx';
import Button from '../Atoms/generalbutton.jsx';
import Toggle from '../Atoms/generalToggle.jsx';
import SettingGroup, { SettingBlock } from '../Molecules/SettingGroup.jsx';
import LanguageSelect from '../Molecules/LanguageSelect.jsx';
import SettingRow from '../Molecules/SettingRow.jsx';
import SegmentedControl from '../Molecules/SegmentedControl.jsx';
import ThemeOption from '../Molecules/ThemeOption.jsx';
import ColorPicker from '../Molecules/ColorPicker.jsx';
import ChoiceSelect from '../Molecules/ChoiceSelect.jsx';
import WallpaperPicker from '../Molecules/WallpaperPicker.jsx';
import AccountTransfer from './AccountTransfer.jsx';
import ChangePassword from './ChangePassword.jsx';
import NowPlayingOptions from './NowPlayingOptions.jsx';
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
import { PLACE_OPTIONS, SECTION_PAGES } from '../../config/sectionPlaces.js';
import { VIDEO_LOAD_OPTIONS, VIDEO_QUALITY_OPTIONS, VIDEO_SIZE_OPTIONS } from '../../config/musicVideos.js';
import { SHORTCUTS, bindingLabel } from '../../config/shortcuts.js';
import { TRANSCODE_BITRATES, TRANSCODE_FILE_TYPES, TRANSCODE_FORMATS } from '../../config/transcodingOptions.js';
import { changeThemeFrom } from '../../utils/themeTransition.js';
import { profileName } from '../../utils/profileStorage.js';
import { isAppDbPersistent } from '../../services/appDb.js';
import { useSettings } from '../../hooks/useSettings.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useHasVault } from '../../hooks/useHasVault.js';
import { useReloadData } from '../../hooks/useReloadData.js';
import { locale, t } from '../../i18n/index.js';

const listOledThemes = () => new Intl.ListFormat(locale).format(THEME_OPTIONS.filter((theme) => theme.hasOled).map((theme) => theme.label));
const getThemeWords = () => [t('theme palette dark light'), ...THEME_OPTIONS.map((theme) => theme.label)].join(' ');

function AccountSettings() {
  const { activeProfile, isGuest, signOut, removeVault } = useAuth();
  const { settings, updateSetting } = useSettings();
  const hasPasscode = useHasVault(activeProfile?.accountId);
  return (
    <>
      <SettingGroup title={t('Session')}>
        <SettingRow
          title={activeProfile ? profileName(activeProfile) : t('Account')}
          description={
            isGuest
              ? t('Guest session. It is shared by everyone who visits, so its settings only stay in this browser.')
              : t('Your profile, settings and photos are kept on the server, so you will find them on every device.')
          }
        >
          <Button text={t('Sign out')} variant="secondary" icon="logout" onClick={signOut} />
        </SettingRow>
        {!isGuest && <ChangePassword />}
        {!isGuest && hasPasscode && (
          <SettingRow title={t('Quick-access passcode')} description={t('Your password is stored encrypted on this device.')}>
            <Button text={t('Remove')} variant="secondary" icon="lock" onClick={() => removeVault(activeProfile.accountId)} />
          </SettingRow>
        )}
      </SettingGroup>

      <SettingGroup title={t('Language')}>
        <SettingRow title={t('Language of the app')} description={t('It changes at once, and the music keeps playing.')}>
          <LanguageSelect value={settings.language} onChange={(value) => updateSetting('language', value)} label={t('Language of the app')} />
        </SettingRow>
      </SettingGroup>

      {!isGuest && (
        <SettingGroup title={t('Profile information')}>
          <SettingBlock words={t('alias picture avatar banner bio color')}>
            <ProfileInfoEditor key={activeProfile.accountId} />
          </SettingBlock>
        </SettingGroup>
      )}

      <SettingGroup title={t('Where it is kept')}>
        <SettingBlock words={t('server browser database copy storage')}>
          <Text
            text={
              isAppDbPersistent()
                ? t('Your profile and listening history are on the server. This browser keeps a copy in its local database.')
                : t("Your profile and listening history are on the server. This browser doesn't allow local databases, so its copy is saved in basic mode.")
            }
          />
        </SettingBlock>
      </SettingGroup>
    </>
  );
}

function AppearanceSettings() {
  const { settings, updateSetting } = useSettings();
  const { activeProfile } = useAuth();
  const currentTheme = THEME_OPTIONS.find((theme) => theme.value === settings.theme);
  return (
    <>
      <SettingGroup title={t('Colors')}>
        <SettingBlock words={getThemeWords()}>
          <div className="dialog-themes" role="radiogroup" aria-label={t('Color palette')}>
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
        </SettingBlock>

        <SettingRow
          title={t('OLED black')}
          description={
            currentTheme?.hasOled
              ? t('A true black background, which turns those pixels off on OLED screens and has more contrast.')
              : t('Only for the dark themes: {themes}.', { themes: listOledThemes() })
          }
        >
          <Toggle
            label={t('OLED black')}
            checked={settings.oled && Boolean(currentTheme?.hasOled)}
            disabled={!currentTheme?.hasOled}
            onChange={(value, event) => changeThemeFrom(event.currentTarget, () => updateSetting('oled', value))}
          />
        </SettingRow>

        <SettingRow title={t('Accent color')} description={t('Buttons, progress bars and highlights.')}>
          <ColorPicker value={settings.accent} presets={ACCENT_PRESETS} onChange={(value) => updateSetting('accent', value)} />
        </SettingRow>

        <SettingRow title={t('Background color')} description={t('Light backgrounds switch the text to dark automatically.')}>
          <ColorPicker value={settings.bgColor} presets={BACKGROUND_PRESETS} onChange={(value) => updateSetting('bgColor', value)} />
        </SettingRow>
      </SettingGroup>

      <SettingGroup title={t('Wallpaper')}>
        <SettingBlock words={t('background image picture photo')}>
          <WallpaperPicker
            accountId={activeProfile.accountId}
            value={settings.wallpaper}
            onChange={(value) => {
              updateSetting('wallpaper', value);
              updateSetting('wallpaperRev', settings.wallpaperRev + 1);
            }}
          />
        </SettingBlock>
      </SettingGroup>

      <SettingGroup title={t('Sizes')}>
        <SettingRow title={t('Text size')} description={t('Applies to the whole app.')}>
          <SegmentedControl label={t('Text size')} options={TEXT_SIZE_OPTIONS} value={settings.textSize} onChange={(value) => updateSetting('textSize', value)} />
        </SettingRow>
        <SettingRow title={t('List size')} description={t('Height of rows and their covers.')}>
          <SegmentedControl label={t('List size')} options={DENSITY_OPTIONS} value={settings.density} onChange={(value) => updateSetting('density', value)} />
        </SettingRow>
        <SettingRow title={t('Card size')} description={t('Albums, artists and carousels.')}>
          <SegmentedControl label={t('Card size')} options={CARD_SIZE_OPTIONS} value={settings.cardSize} onChange={(value) => updateSetting('cardSize', value)} />
        </SettingRow>
      </SettingGroup>
    </>
  );
}

function LayoutSettings() {
  const { isServerAdmin } = useAuth();
  const { settings, updateSetting } = useSettings();
  const pageOptions = [{ value: 'general', label: t('Same as the rest') }, ...PLACE_OPTIONS];
  const choose = (pageId, place) => updateSetting('pagePlaces', { ...settings.pagePlaces, [pageId]: place });
  return (
    <SettingGroup title={t('Sections of the pages')}>
      <SettingRow
        title={t('Position of the sections')}
        description={t('Where the menu of each page goes, such as this one or the one of User Activity. On narrow screens there is no room at the sides, so it goes above or below.')}
      >
        <SegmentedControl label={t('Position of the sections')} options={PLACE_OPTIONS} value={settings.sectionPlace} onChange={(value) => updateSetting('sectionPlace', value)} />
      </SettingRow>
      <SettingRow title={t('Advanced options')} description={t('Choose a different position for each page.')}>
        <Toggle label={t('Advanced options')} checked={settings.sectionsByPage} onChange={(value) => updateSetting('sectionsByPage', value)} />
      </SettingRow>
      {settings.sectionsByPage &&
        SECTION_PAGES.filter((page) => isServerAdmin || !page.isAdminOnly).map((page) => (
          <SettingRow key={page.id} title={page.label} description={page.description}>
            <ChoiceSelect
              label={t('Position of the sections in {page}', { page: page.label })}
              options={pageOptions}
              value={settings.pagePlaces[page.id] ?? 'general'}
              onChange={(place) => choose(page.id, place)}
            />
          </SettingRow>
        ))}
    </SettingGroup>
  );
}

function TextSettings() {
  const { settings, updateSetting } = useSettings();
  return (
    <>
      <SettingGroup title={t('Fonts by area')}>
        <SettingRow title={t('General text')} description={t('Menus, lists and most of the interface.')}>
          <ChoiceSelect label={t('General font')} options={FONT_OPTIONS} value={settings.fontBody} onChange={(value) => updateSetting('fontBody', value)} />
        </SettingRow>
        <SettingRow title={t('Headings')} description={t('Section headings and the now-playing title.')}>
          <ChoiceSelect label={t('Heading font')} options={FONT_OPTIONS} value={settings.fontHeading} onChange={(value) => updateSetting('fontHeading', value)} />
        </SettingRow>
        <SettingRow title={t('Player bar')} description={t('Song name and controls.')}>
          <ChoiceSelect label={t('Player bar font')} options={FONT_OPTIONS} value={settings.fontPlayer} onChange={(value) => updateSetting('fontPlayer', value)} />
        </SettingRow>
        <SettingRow title={t('Lyrics')} description={t('Synced song lyrics, in the panel and in now playing.')}>
          <ChoiceSelect label={t('Lyrics font')} options={FONT_OPTIONS} value={settings.fontLyrics} onChange={(value) => updateSetting('fontLyrics', value)} />
        </SettingRow>
      </SettingGroup>
    </>
  );
}

function StyleSettings() {
  const { settings, updateSetting } = useSettings();
  return (
    <>
      <SettingGroup title={t('Styles')}>
        <SettingRow title={t('Player bar')} description={t('Shape and look of the bottom bar.')}>
          <ChoiceSelect label={t('Player bar style')} options={PLAYER_STYLE_OPTIONS} value={settings.playerStyle} onChange={(value) => updateSetting('playerStyle', value)} />
        </SettingRow>
        <SettingRow title={t('Song lists')} description={t('How rows are drawn.')}>
          <ChoiceSelect label={t('List style')} options={LIST_STYLE_OPTIONS} value={settings.listStyle} onChange={(value) => updateSetting('listStyle', value)} />
        </SettingRow>
        <SettingRow title={t('Cover shape')} description={t('Songs, queue and album cards.')}>
          <SegmentedControl label={t('Cover shape')} options={COVER_SHAPE_OPTIONS} value={settings.coverShape} onChange={(value) => updateSetting('coverShape', value)} />
        </SettingRow>
        <SettingRow title={t('Panel corners')} description={t('Dialogs, cards and panels.')}>
          <SegmentedControl label={t('Corners')} options={RADIUS_OPTIONS} value={settings.radius} onChange={(value) => updateSetting('radius', value)} />
        </SettingRow>
        <SettingRow title={t('Animations')} description={t('Reducing them helps on slower devices or if motion makes you dizzy.')}>
          <SegmentedControl label={t('Animations')} options={MOTION_OPTIONS} value={settings.motion} onChange={(value) => updateSetting('motion', value)} />
        </SettingRow>
      </SettingGroup>
    </>
  );
}

function PlaybackSettings() {
  const { settings, updateSetting, updateTranscoding, updateTranscodingType } = useSettings();
  return (
    <>
      <SettingGroup title={t('Queue')}>
        <SettingRow title={t('Autoplay')} description={t('When the queue ends, continue with random songs from your library.')}>
          <Toggle label={t('Autoplay')} checked={settings.autoQueue} onChange={(value) => updateSetting('autoQueue', value)} />
        </SettingRow>
      </SettingGroup>

      <SettingGroup title={t('Transcoding')}>
        <SettingRow
          title={t('Transcode audio')}
          description={t('The server converts music to a lighter format before sending it: less data in exchange for some quality. Applies from the next song.')}
        >
          <Toggle label={t('Transcode audio')} checked={settings.transcoding.enabled} onChange={(value) => updateTranscoding('enabled', value)} />
        </SettingRow>

        {settings.transcoding.enabled && (
          <>
            <SettingRow title={t('Output format')} description={t('Opus sounds better at lower bitrates, but not every browser can play it.')}>
              <SegmentedControl label={t('Output format')} options={TRANSCODE_FORMATS} value={settings.transcoding.format} onChange={(value) => updateTranscoding('format', value)} />
            </SettingRow>
            <SettingRow title={t('Maximum quality')} description={t('Higher bitrate = better quality and more data.')}>
              <ChoiceSelect
                label={t('Maximum quality')}
                options={TRANSCODE_BITRATES}
                value={settings.transcoding.maxBitRate}
                onChange={(value) => updateTranscoding('maxBitRate', Number(value))}
              />
            </SettingRow>

            <SettingBlock words={t('file types format')}>
              <Text text={t('Only apply to these file types (others are sent as is)')} />
            </SettingBlock>
            {TRANSCODE_FILE_TYPES.map((type) => (
              <SettingRow key={type.id} title={type.label} description={type.note}>
                <Toggle
                  label={t('Transcode {format}', { format: type.label })}
                  checked={Boolean(settings.transcoding.types[type.id])}
                  onChange={(value) => updateTranscodingType(type.id, value)}
                />
              </SettingRow>
            ))}

            <SettingRow title={t('Respect data saver')} description={t('If the browser asks to save data, everything is transcoded regardless of file type.')}>
              <Toggle label={t('Respect data saver')} checked={settings.transcoding.respectDataSaver} onChange={(value) => updateTranscoding('respectDataSaver', value)} />
            </SettingRow>
          </>
        )}
      </SettingGroup>
    </>
  );
}

function VideoSettings() {
  const { settings, updateSetting } = useSettings();
  return (
    <>
      <SettingGroup title={t('Music videos')}>
        <SettingRow
          title={t('Show music videos')}
          description={t("If the MusicVideos folder has a video for the song, it replaces the cover (muted: the audio is still the song's). Turn it off to just listen.")}
        >
          <Toggle label={t('Show music videos')} checked={settings.musicVideos} onChange={(value) => updateSetting('musicVideos', value)} />
        </SettingRow>
        <SettingRow
          title={t('Video size')}
          description={t('Size in the left column of the now-playing screen. For a larger picture, use the video icon in the view bar.')}
        >
          <SegmentedControl label={t('Video size')} options={VIDEO_SIZE_OPTIONS} value={settings.videoSize} onChange={(value) => updateSetting('videoSize', value)} />
        </SettingRow>
        <SettingRow title={t('Show details with video')} description={t('Keeps the title, artist and song details below the video.')}>
          <Toggle label={t('Show details with video')} checked={settings.videoShowInfo} onChange={(value) => updateSetting('videoShowInfo', value)} />
        </SettingRow>
      </SettingGroup>

      <SettingGroup title={t('Quality and data')}>
        <SettingRow
          title={t('Video quality')}
          description={t('Automatic chooses by view, screen and connection: the lightest version in the mini player and left column, and the original or 720p in the large view. Data saver always uses the lightest one. Videos without lighter versions use the original.')}
        >
          <SegmentedControl label={t('Video quality')} options={VIDEO_QUALITY_OPTIONS} value={settings.videoQuality} onChange={(value) => updateSetting('videoQuality', value)} />
        </SettingRow>
      </SettingGroup>

      <SettingGroup title={t('Slow connections')}>
        <SettingRow
          title={t('Video loading')}
          description={t("Automatic: on a slow connection or with data saver on, the video isn't downloaded until you press “Load video”. Manual: never loads on its own.")}
        >
          <SegmentedControl label={t('Video loading')} options={VIDEO_LOAD_OPTIONS} value={settings.videoLoadMode} onChange={(value) => updateSetting('videoLoadMode', value)} />
        </SettingRow>
        <SettingRow title={t('Audio waits for video')} description={t('If the video is still loading, the music pauses (12 s at most) until it can play smoothly.')}>
          <Toggle label={t('Audio waits for video')} checked={settings.audioWaitsVideo} onChange={(value) => updateSetting('audioWaitsVideo', value)} />
        </SettingRow>
        <SettingRow title={t('Video waits for audio')} description={t('If the music is loading, the video stops and resumes along with it.')}>
          <Toggle label={t('Video waits for audio')} checked={settings.videoWaitsAudio} onChange={(value) => updateSetting('videoWaitsAudio', value)} />
        </SettingRow>
        <SettingBlock words={t('connection pause retry lighter version')}>
          <Text text={t("If the connection can't keep up with a video, a lighter version is used when there is one, except with Original. Otherwise the video pauses so it doesn't affect the audio, and you can retry it at any time.")} />
        </SettingBlock>
      </SettingGroup>
    </>
  );
}

function ShortcutSettings() {
  const { settings, updateSetting } = useSettings();
  return (
    <SettingGroup title={t('Keyboard shortcuts')}>
      <SettingRow
        title={t('Move around with the keyboard')}
        description={t('Tab goes from button to button, and Space presses the chosen one. When off, Space always plays or pauses, and Tab only works in forms and windows like this one.')}
      >
        <Toggle label={t('Move around with the keyboard')} checked={settings.keyboardNavigation} onChange={(value) => updateSetting('keyboardNavigation', value)} />
      </SettingRow>
      <SettingBlock words={[t('keys'), ...Object.values(SHORTCUTS).map((shortcut) => shortcut.name)].join(' ')}>
        <Text text={t('Available everywhere except while typing in a field. Hover over a button to see its shortcut.')} />
        <ul className="shortcut-list">
          {Object.values(SHORTCUTS).map((shortcut) => (
            <li key={shortcut.name}>
              <span>{shortcut.name}</span>
              <kbd>{shortcut.bindings.map(bindingLabel).join(' · ')}</kbd>
            </li>
          ))}
        </ul>
      </SettingBlock>
    </SettingGroup>
  );
}

function DataSettings() {
  const { settings, updateSetting, resetSettings } = useSettings();
  const { clearStoredData } = useReloadData();
  const restoreAll = () => {
    if (window.confirm(t('Restore every setting to its original option?'))) resetSettings();
  };
  return (
    <>
      <SettingGroup title={t('Downloaded data')}>
        <SettingRow
          title={t('Use cached data')}
          description={t('Reuses what has already been downloaded and only updates with “Reload data” or a page refresh. When off, every screen requests its data again.')}
        >
          <Toggle label={t('Use cached data')} checked={settings.useCache} onChange={(value) => updateSetting('useCache', value)} />
        </SettingRow>
        <SettingRow title={t('Stored data')} description={t("Discards cached data and requests what you're currently viewing again.")}>
          <Button text={t('Clear and reload')} variant="secondary" icon="refresh" onClick={clearStoredData} />
        </SettingRow>
      </SettingGroup>

      <SettingGroup title={t('Backup')}>
        <AccountTransfer />
      </SettingGroup>

      <SettingGroup title={t('Original settings')}>
        <SettingRow
          title={t('Restore every setting')}
          description={t('Puts back the original options of all the sections, and of the now-playing screen. Your profile, photos and history stay.')}
        >
          <Button text={t('Restore all')} variant="secondary" icon="refresh" onClick={restoreAll} />
        </SettingRow>
      </SettingGroup>
    </>
  );
}

const PANELS = {
  account: AccountSettings,
  data: DataSettings,
  appearance: AppearanceSettings,
  layout: LayoutSettings,
  text: TextSettings,
  styles: StyleSettings,
  nowPlaying: NowPlayingOptions,
  playback: PlaybackSettings,
  video: VideoSettings,
  shortcuts: ShortcutSettings,
};

// section: one of config/settingsSections.js
function SettingsSection({ section }) {
  const Panel = PANELS[section];
  return <Panel />;
}

export default SettingsSection;
