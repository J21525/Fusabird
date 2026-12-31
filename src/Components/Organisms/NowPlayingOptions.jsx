import Toggle from '../Atoms/generalToggle.jsx';
import ChoiceSelect from '../Molecules/ChoiceSelect.jsx';
import SegmentedControl from '../Molecules/SegmentedControl.jsx';
import SettingGroup, { SettingBlock } from '../Molecules/SettingGroup.jsx';
import SettingRow from '../Molecules/SettingRow.jsx';
import { VIDEO_SIZE_OPTIONS } from '../../config/musicVideos.js';
import {
  ACCENT_OPTIONS,
  BACKGROUND_OPTIONS,
  COVER_SIZE_OPTIONS,
  ELEMENT_OPTIONS,
  LYRICS_ALIGN_OPTIONS,
  LYRICS_SIZE_OPTIONS,
} from '../../config/nowPlayingOptions.js';
import { FONT_OPTIONS } from '../../config/settingsOptions.js';
import { useNowPlayingAccent } from '../../hooks/useNowPlayingAccent.js';
import { useSettings } from '../../hooks/useSettings.js';
import { getAccentOnDark } from '../../utils/settingsStorage.js';
import { t } from '../../i18n/index.js';
import '../Organisms/NowPlayingSettings.css';

// Options of the now-playing screen: the same ones on that screen and in the settings of the app, with the same values
function NowPlayingOptions() {
  const { settings, updateSetting, updateNowPlaying, updateNowPlayingElement } = useSettings();
  const options = settings.nowPlaying;
  const accentColor = useNowPlayingAccent();
  const size = LYRICS_SIZE_OPTIONS.find((item) => item.value === options.lyricsSize) ?? LYRICS_SIZE_OPTIONS[1];

  const previewStyle = {
    fontFamily: 'var(--font-lyrics, inherit)',
    fontSize: `calc(22px * var(--text-scale) * ${size.scale})`,
    textAlign: options.lyricsAlign,
  };

  return (
    <>
      <SettingGroup title={t('Lyrics')}>
        <SettingBlock words={t('Lyrics preview')}>
          <div className="np-settings-preview" role="group" aria-label={t('Lyrics preview')}>
            <p style={{ ...previewStyle, opacity: 0.6 }}>{t('An earlier line of the song')}</p>
            <p style={{ ...previewStyle, color: accentColor, fontWeight: 800 }}>{t('This is how the current line looks')}</p>
            <p style={{ ...previewStyle, opacity: 0.6 }}>{t('And the line that comes next')}</p>
          </div>
        </SettingBlock>
        <SettingRow title={t('Font')} description={t('The same one in the lyrics panel.')}>
          <ChoiceSelect label={t('Lyrics font')} options={FONT_OPTIONS} value={settings.fontLyrics} onChange={(value) => updateSetting('fontLyrics', value)} />
        </SettingRow>
        <SettingRow title={t('Size')} description={t('Size of the lyrics text.')}>
          <SegmentedControl label={t('Lyrics size')} options={LYRICS_SIZE_OPTIONS} value={options.lyricsSize} onChange={(value) => updateNowPlaying('lyricsSize', value)} />
        </SettingRow>
        <SettingRow title={t('Alignment')}>
          <SegmentedControl label={t('Lyrics alignment')} options={LYRICS_ALIGN_OPTIONS} value={options.lyricsAlign} onChange={(value) => updateNowPlaying('lyricsAlign', value)} />
        </SettingRow>
      </SettingGroup>

      <SettingGroup title={t('Colors')}>
        <SettingRow title={t('Accent color')} description={t('Used for the current lyrics line and the visualizer.')}>
          <div className="np-swatches" role="radiogroup" aria-label={t('Accent color')}>
            {ACCENT_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={options.accent === option.value}
                aria-label={option.label}
                title={option.label}
                className={`np-swatch${options.accent === option.value ? ' active' : ''}${option.value === 'cover' ? ' cover' : ''}${option.value === 'app' ? ' app' : ''}`}
                style={option.value === 'cover' ? undefined : { backgroundColor: option.color ?? getAccentOnDark(settings) }}
                onClick={() => updateNowPlaying('accent', option.value)}
              />
            ))}
          </div>
        </SettingRow>
        <SettingRow title={t('Background')} description={t('What sits behind the cover and lyrics.')}>
          <SegmentedControl label={t('Background')} options={BACKGROUND_OPTIONS} value={options.background} onChange={(value) => updateNowPlaying('background', value)} />
        </SettingRow>
      </SettingGroup>

      <SettingGroup title={t('Cover and video')}>
        <SettingRow title={t('Cover size')}>
          <SegmentedControl label={t('Cover size')} options={COVER_SIZE_OPTIONS} value={options.coverSize} onChange={(value) => updateNowPlaying('coverSize', value)} />
        </SettingRow>
        <SettingRow title={t('Show music videos')} description={t('When the song has one, instead of the cover.')}>
          <Toggle label={t('Show music videos')} checked={settings.musicVideos} onChange={(value) => updateSetting('musicVideos', value)} />
        </SettingRow>
        <SettingRow title={t('Video size')}>
          <SegmentedControl label={t('Video size')} options={VIDEO_SIZE_OPTIONS} value={settings.videoSize} onChange={(value) => updateSetting('videoSize', value)} />
        </SettingRow>
        <SettingRow title={t('Show details with video')} description={t('Keeps the title, artist and song details below the video.')}>
          <Toggle label={t('Show details with video')} checked={settings.videoShowInfo} onChange={(value) => updateSetting('videoShowInfo', value)} />
        </SettingRow>
      </SettingGroup>

      <SettingGroup title={t('Details below the cover')}>
        {ELEMENT_OPTIONS.map((element) => (
          <SettingRow key={element.id} title={element.label}>
            <Toggle
              checked={options.elements[element.id]}
              onChange={(visible) => updateNowPlayingElement(element.id, visible)}
              label={t('Show {name}', { name: element.label })}
            />
          </SettingRow>
        ))}
      </SettingGroup>
    </>
  );
}

export default NowPlayingOptions;
