import { useState } from 'react';
import ProfileAvatar from '../Atoms/ProfileAvatar.jsx';
import TextField from '../Atoms/generalTextField.jsx';
import Button from '../Atoms/generalbutton.jsx';
import AvatarPicker from './AvatarPicker.jsx';
import '../Molecules/ProfileFields.css';

// Profile name and picture, shared by account creation and profile editing.
function ProfileFields({ displayName, avatarId, customImage, nameError, onChange, disabled = false }) {
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  return (
    <div className="profile-fields">
      <div className="profile-fields-top">
        <ProfileAvatar avatarId={avatarId} customImage={customImage} name="Profile picture" size={84} />
        <div className="profile-fields-name">
          <TextField
            id="profile-display-name"
            label="Profile name"
            value={displayName}
            onChange={(value) => onChange({ displayName: value })}
            autoComplete="nickname"
            maxLength={24}
            error={nameError}
            disabled={disabled}
          />
          <Button
            text={isPickerOpen ? 'Hide pictures' : 'Change picture'}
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
