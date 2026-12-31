import Button from '../Atoms/generalbutton.jsx';
import Toggle from '../Atoms/generalToggle.jsx';
import SegmentedControl from '../Molecules/SegmentedControl.jsx';
import SettingRow from '../Molecules/SettingRow.jsx';
import QuickPicker from '../Molecules/QuickPicker.jsx';
import { useSettings } from '../../hooks/useSettings.js';
import {
  ACCENT_OPTIONS,
  BACKGROUND_OPTIONS,
  COVER_SIZE_OPTIONS,
  ELEMENT_OPTIONS,
  LYRICS_ALIGN_OPTIONS,
  LYRICS_FONT_OPTIONS,
  LYRICS_SIZE_OPTIONS,
} from '../../config/nowPlayingOptions.js';
import { localized, t } from '../../i18n/index.js';
import '../Organisms/NowPlayingPanels.css';
import '../Organisms/NowPlayingSettings.css';

const fontPickerOptions = localized(() => LYRICS_FONT_OPTIONS.map((font) => ({
  value: font.value,
  label: font.label,
  description: 'Aa Bb 123',
  fontFamily: font.stack,
})));

// Now-playing settings: lyrics, colors, cover and visible details. Changes apply immediately and are remembered.
function NowPlayingSettings({ accentColor }) {
  const { settings, updateNowPlaying, updateNowPlayingElement, resetNowPlaying } = useSettings();
  const options = settings.nowPlaying;

  const font = LYRICS_FONT_OPTIONS.find((item) => item.value === options.lyricsFont) ?? LYRICS_FONT_OPTIONS[0];
  const size = LYRICS_SIZE_OPTIONS.find((item) => item.value === options.lyricsSize) ?? LYRICS_SIZE_OPTIONS[1];

  const previewStyle = {
    fontFamily: font.stack,
    fontSize: `calc(22px * var(--text-scale) * ${size.scale})`,
    textAlign: options.lyricsAlign,
  };

  return (
    <div className="np-panel">
      <div className="np-panel-header">
        <h3 className="np-panel-title">{t('Now playing settings')}</h3>
        <Button text={t('Reset')} variant="secondary" icon="refresh" onClick={resetNowPlaying} />
      </div>

      <section className="np-card np-settings-preview" aria-label={t('Lyrics preview')}>
        <p style={{ ...previewStyle, opacity: 0.4 }}>{t('An earlier line of the song')}</p>
        <p style={{ ...previewStyle, color: accentColor, fontWeight: 800 }}>{t('This is how the current line looks')}</p>
        <p style={{ ...previewStyle, opacity: 0.4 }}>{t('And the line that comes next')}</p>
      </section>

      <section className="np-card">
        <h4 className="np-card-title">{t('Lyrics')}</h4>
        <div className="np-settings-block">
          <span className="np-settings-label">{t('Font')}</span>
          <QuickPicker
            compact
            label={t('Lyrics font')}
            options={fontPickerOptions}
            value={options.lyricsFont}
            onChange={(value) => updateNowPlaying('lyricsFont', value)}
          />
        </div>
        <SettingRow title={t('Size')} description={t('Size of the lyrics text.')}>
          <SegmentedControl
            label={t('Lyrics size')}
            options={LYRICS_SIZE_OPTIONS}
            value={options.lyricsSize}
            onChange={(value) => updateNowPlaying('lyricsSize', value)}
          />
        </SettingRow>
        <SettingRow title={t('Alignment')}>
          <SegmentedControl
            label={t('Lyrics alignment')}
            options={LYRICS_ALIGN_OPTIONS}
            value={options.lyricsAlign}
            onChange={(value) => updateNowPlaying('lyricsAlign', value)}
          />
        </SettingRow>
      </section>

      <section className="np-card">
        <h4 className="np-card-title">{t('Colors')}</h4>
        <div className="np-settings-block">
          <span className="np-settings-label">{t('Accent color')}</span>
          <div className="np-swatches" role="radiogroup" aria-label={t('Accent color')}>
            {ACCENT_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={options.accent === option.value}
                aria-label={option.label}
                title={option.label}
                className={`np-swatch${options.accent === option.value ? ' active' : ''}${option.color ? '' : ' cover'}`}
                style={option.color ? { backgroundColor: option.color } : undefined}
                onClick={() => updateNowPlaying('accent', option.value)}
              />
            ))}
          </div>
          <span className="np-hint">{t('Used for the current lyrics line and the visualizer.')}</span>
        </div>
        <SettingRow title={t('Background')} description={t('What sits behind the cover and lyrics.')}>
          <SegmentedControl
            label={t('Background')}
            options={BACKGROUND_OPTIONS}
            value={options.background}
            onChange={(value) => updateNowPlaying('background', value)}
          />
        </SettingRow>
      </section>

      <section className="np-card">
        <h4 className="np-card-title">{t('Cover')}</h4>
        <SettingRow title={t('Cover size')}>
          <SegmentedControl
            label={t('Cover size')}
            options={COVER_SIZE_OPTIONS}
            value={options.coverSize}
            onChange={(value) => updateNowPlaying('coverSize', value)}
          />
        </SettingRow>
      </section>

      <section className="np-card">
        <h4 className="np-card-title">{t('Details below the cover')}</h4>
        {ELEMENT_OPTIONS.map((element) => (
          <SettingRow key={element.id} title={element.label}>
            <Toggle
              checked={options.elements[element.id]}
              onChange={(visible) => updateNowPlayingElement(element.id, visible)}
              label={t('Show {name}', { name: element.label })}
            />
          </SettingRow>
        ))}
      </section>
    </div>
  );
}

export default NowPlayingSettings;
