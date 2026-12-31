import { useState } from 'react';
import ProfileAvatar from '../Atoms/ProfileAvatar.jsx';
import TextField from '../Atoms/generalTextField.jsx';
import Button from '../Atoms/generalbutton.jsx';
import AvatarPicker from './AvatarPicker.jsx';
import { t } from '../../i18n/index.js';
import '../Molecules/ProfileFields.css';

// Alias and picture of the profile
function ProfileFields({ alias, avatarId, customImage, aliasError, onChange, disabled = false }) {
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  return (
    <div className="profile-fields">
      <div className="profile-fields-top">
        <ProfileAvatar avatarId={avatarId} customImage={customImage} name="Profile picture" size={84} />
        <div className="profile-fields-name">
          <TextField
            id="profile-alias"
            label={t('Alias (optional)')}
            value={alias}
            onChange={(value) => onChange({ alias: value })}
            autoComplete="nickname"
            maxLength={24}
            error={aliasError}
            disabled={disabled}
          />
          <Button
            text={isPickerOpen ? t('Hide pictures') : t('Change picture')}
            onClick={() => setIsPickerOpen((open) => !open)}
            disabled={disabled}
          />
        </div>
      </div>
      {isPickerOpen && (
        <AvatarPicker
          avatarId={avatarId}
          customImage={customImage}
          onChange={(changes) => onChange({ avatarId: changes.avatarId, customImage: changes.customImage })}
        />
      )}
    </div>
  );
}

export default ProfileFields;
