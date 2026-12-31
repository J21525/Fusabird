import { useRef, useState } from 'react';
import Button from '../Atoms/generalbutton.jsx';
import TextField from '../Atoms/generalTextField.jsx';
import ColorPicker from '../Molecules/ColorPicker.jsx';
import ProfileFields from '../Molecules/ProfileFields.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { deleteAccountImage, saveAccountImage } from '../../services/accountSync.js';
import { bannerCss } from '../../utils/banner.js';
import { WALLPAPERS } from '../../config/wallpapers.js';
import { validateAlias } from '../../utils/credentialRules.js';
import { imageFileToBlob } from '../../utils/profileStorage.js';
import { ACCENT_PRESETS } from '../../config/settingsOptions.js';
import { t } from '../../i18n/index.js';
import '../Organisms/ProfileInfoEditor.css';

// Edits the profile: alias, picture, banner, bio and color. The server keeps it, so it is the same on every device.
function ProfileInfoEditor() {
  const { activeProfile, updateProfile } = useAuth();
  const bannerInputRef = useRef(null);
  const [look, setLook] = useState({
    alias: activeProfile.alias,
    avatarId: activeProfile.avatarId,
    customImage: activeProfile.customImage,
  });
  const [bio, setBio] = useState(activeProfile.bio ?? '');
  const [color, setColor] = useState(activeProfile.color ?? 'theme');
  const [bannerId, setBannerId] = useState(activeProfile.bannerImageId);
  const [aliasError, setAliasError] = useState('');
  const [message, setMessage] = useState('');

  const bannerImage = bannerCss(bannerId);

  const handleBanner = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      setBannerId(await saveAccountImage('banner', await imageFileToBlob(file, 1200)));
      setMessage('');
    } catch (error) {
      setMessage(error.message);
    }
  };

  const removeBanner = async () => {
    await deleteAccountImage('banner');
    setBannerId(null);
  };

  const handleSave = () => {
    const error = validateAlias(look.alias);
    setAliasError(error);
    if (error) return;
    updateProfile({
      ...look,
      alias: look.alias.trim(),
      bio: bio.trim().slice(0, 120),
      color: color === 'theme' ? null : color,
      bannerImageId: bannerId,
    });
    setMessage(t('Profile saved.'));
  };

  return (
    <div className="profile-info-editor">
      <div
        className="profile-info-banner"
        style={bannerImage ? { backgroundImage: bannerImage } : { backgroundColor: color === 'theme' ? undefined : color }}
      >
        <div className="profile-info-banner-actions">
          <Button text={t('Upload my photo')} onClick={() => bannerInputRef.current?.click()} />
          {bannerImage && <Button text={t('Remove')} onClick={removeBanner} />}
        </div>
        <input ref={bannerInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={handleBanner} />
      </div>

      <div className="profile-info-presets" role="radiogroup" aria-label={t('Built-in banners')}>
        {WALLPAPERS.map((wallpaper) => (
          <button
            key={wallpaper.id}
            type="button"
            role="radio"
            aria-checked={bannerId === `builtin:${wallpaper.id}`}
            aria-label={t('Banner {name}', { name: wallpaper.label })}
            title={wallpaper.label}
            className={`profile-info-preset${bannerId === `builtin:${wallpaper.id}` ? ' is-selected' : ''}`}
            style={{ backgroundImage: bannerCss(`builtin:${wallpaper.id}`) }}
            onClick={() => setBannerId(`builtin:${wallpaper.id}`)}
          />
        ))}
      </div>

      <ProfileFields
        alias={look.alias}
        avatarId={look.avatarId}
        customImage={look.customImage}
        aliasError={aliasError}
        onChange={(changes) => setLook((current) => ({ ...current, ...changes }))}
      />

      <TextField id="profile-bio" label={t('Bio (optional)')} value={bio} onChange={setBio} maxLength={120} autoComplete="off" />

      <div className="profile-info-color">
        <span className="text-field-label">{t('Profile color')}</span>
        <ColorPicker value={color} presets={ACCENT_PRESETS} onChange={setColor} themeLabel={t('No color')} />
      </div>

      <div className="profile-info-actions">
        <Button text={t('Save profile')} variant="primary" icon="check" onClick={handleSave} />
        {message && <span className="profile-info-message" role="status">{message}</span>}
      </div>
    </div>
  );
}

export default ProfileInfoEditor;
