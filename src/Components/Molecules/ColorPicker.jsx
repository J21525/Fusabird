import Icon from '../Atoms/generalIcon.jsx';
import { t } from '../../i18n/index.js';
import '../Molecules/ColorPicker.css';

// Color picker: palette default, presets, or any color through the browser's picker
function ColorPicker({ value, presets, onChange, themeLabel = t('Palette') }) {
  const isCustom = value !== 'theme' && !presets.includes(value);

  return (
    <div className="color-picker" role="radiogroup" aria-label={t('Color')}>
      <button
        type="button"
        role="radio"
        aria-checked={value === 'theme'}
        aria-label={themeLabel}
        title={themeLabel}
        className={`color-swatch color-swatch-theme${value === 'theme' ? ' is-selected' : ''}`}
        onClick={() => onChange('theme')}
      >
        <Icon name="refresh" size={16} />
      </button>

      {presets.map((color) => (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={value === color}
          aria-label={color}
          title={color}
          className={`color-swatch${value === color ? ' is-selected' : ''}`}
          style={{ backgroundColor: color }}
          onClick={() => onChange(color)}
        />
      ))}

      <label className={`color-swatch color-swatch-custom${isCustom ? ' is-selected' : ''}`} title={t('Pick another color')}>
        <input
          type="color"
          value={isCustom ? value : '#3b82f6'}
          onChange={(event) => onChange(event.target.value)}
          aria-label={t('Pick another color')}
        />
      </label>
    </div>
  );
}

export default ColorPicker;
