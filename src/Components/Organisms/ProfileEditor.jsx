import { useState } from 'react';
import Text from '../Atoms/generalText.jsx';
import Button from '../Atoms/generalbutton.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import ProfileFields from '../Molecules/ProfileFields.jsx';
import { validateDisplayName } from '../../utils/credentialRules.js';
import { useHasVault } from '../../hooks/useHasVault.js';
import '../Organisms/LoginForm.css';

// Renames a saved profile, changes its picture, or forgets it (removing its local data).
// Everything stays on this device; nothing is sent to Navidrome.
function ProfileEditor({ profile, onSave, onForget, onRemoveVault, onBack }) {
  const hasPasscode = useHasVault(profile.accountId);
  const [look, setLook] = useState({
    displayName: profile.displayName,
    avatarId: profile.avatarId,
    customImage: profile.customImage,
  });
  const [nameError, setNameError] = useState('');
  const [isConfirmingForget, setIsConfirmingForget] = useState(false);

  const handleSave = () => {
    const error = validateDisplayName(look.displayName);
    setNameError(error);
    if (error) return;
    onSave({ ...look, displayName: look.displayName.trim() || profile.username });
  };

  return (
    <div className="login-form">
      <div className="login-form-header">
        <IconButton icon="chevron-left" label="Back to profiles" onClick={onBack} />
        <Text text="Edit profile" variant="section" />
      </div>

      <Text text={`Navidrome account: ${profile.username}`} />

      <ProfileFields
        displayName={look.displayName}
        avatarId={look.avatarId}
        customImage={look.customImage}
        nameError={nameError}
        onChange={(changes) => setLook((current) => ({ ...current, ...changes }))}
      />

      <Button variant="primary" text="Save changes" icon="check" onClick={handleSave} />

      {hasPasscode && (
        <Button variant="secondary" text="Remove quick-access passcode" icon="lock" onClick={onRemoveVault} />
      )}

      {isConfirmingForget ? (
        <>
          <Text text="This profile and its settings will be removed from this device. Your Navidrome account is not affected." />
          <Button variant="secondary" text="Yes, forget profile" icon="trash" onClick={onForget} />
          <Button variant="secondary" text="Cancel" onClick={() => setIsConfirmingForget(false)} />
        </>
      ) : (
        <Button variant="secondary" text="Forget this profile" icon="trash" onClick={() => setIsConfirmingForget(true)} />
      )}
    </div>
  );
}

export default ProfileEditor;
