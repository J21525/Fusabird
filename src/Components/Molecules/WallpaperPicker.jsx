import { useRef, useState } from 'react';
import Button from '../Atoms/generalbutton.jsx';
import { WALLPAPERS, wallpaperToCss } from '../../config/wallpapers.js';
import { deleteAccountImage, saveAccountImage } from '../../services/accountSync.js';
import { getImageUrl } from '../../services/appDb.js';
import { imageFileToBlob } from '../../utils/profileStorage.js';
import { t } from '../../i18n/index.js';
import '../Molecules/WallpaperPicker.css';

// Wallpaper picker: none, a built-in drawing, or an uploaded photo
function WallpaperPicker({ accountId, value, onChange }) {
  const fileInputRef = useRef(null);
  const [error, setError] = useState('');
  const customUrl = getImageUrl(`wallpaper:${accountId}`);

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      await saveAccountImage('wallpaper', await imageFileToBlob(file, 1920));
      setError('');
      onChange('custom'); // the caller bumps the revision counter
    } catch (caught) {
      setError(caught.message);
    }
  };

  const removeCustom = async () => {
    await deleteAccountImage('wallpaper');
    onChange('none');
  };

  return (
    <div className="wallpaper-picker">
      <div className="wallpaper-grid" role="radiogroup" aria-label={t('Wallpaper')} data-manual>
        <button
          type="button"
          role="radio"
          aria-checked={value === 'none'}
          className={`wallpaper-option wallpaper-none${value === 'none' ? ' is-selected' : ''}`}
          onClick={() => onChange('none')}
        >
          {t('None')}
        </button>
        {WALLPAPERS.map((wallpaper) => (
          <button
            key={wallpaper.id}
            type="button"
            role="radio"
            aria-checked={value === wallpaper.id}
            aria-label={wallpaper.label}
            title={wallpaper.label}
            className={`wallpaper-option${value === wallpaper.id ? ' is-selected' : ''}`}
            style={{ backgroundImage: wallpaperToCss(wallpaper) }}
            onClick={() => onChange(wallpaper.id)}
          />
        ))}
        {customUrl && (
          <button
            type="button"
            role="radio"
            aria-checked={value === 'custom'}
            aria-label={t('My photo')}
            title={t('My photo')}
            className={`wallpaper-option${value === 'custom' ? ' is-selected' : ''}`}
            style={{ backgroundImage: `url("${customUrl}")` }}
            onClick={() => onChange('custom')}
          />
        )}
      </div>
      <div className="wallpaper-actions">
        <Button text={customUrl ? t('Change my photo') : t('Use my own photo')} onClick={() => fileInputRef.current?.click()} />
        {customUrl && <Button text={t('Remove my photo')} onClick={removeCustom} />}
        <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={handleFile} />
      </div>
      {error && (
        <p className="wallpaper-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export default WallpaperPicker;
