import { useState } from 'react';
import Text from '../Atoms/generalText.jsx';
import Button from '../Atoms/generalbutton.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import { useHasVault } from '../../hooks/useHasVault.js';
import '../Organisms/LoginForm.css';

// What this device remembers about an account, before signing in. The profile itself is edited in Settings → Account.
function ProfileEditor({ profile, onForget, onRemoveVault, onBack }) {
  const hasPasscode = useHasVault(profile.accountId);
  const [isConfirmingForget, setIsConfirmingForget] = useState(false);

  return (
    <div className="login-form">
      <div className="login-form-header">
        <IconButton icon="chevron-left" label="Back to accounts" onClick={onBack} />
        <Text text={profile.username} variant="section" />
      </div>

      <Text text={"To change the picture or the alias, sign in and open Settings → Account."} />

      {hasPasscode && (
        <Button variant="secondary" text="Remove quick-access passcode" icon="lock" onClick={onRemoveVault} />
      )}

      {isConfirmingForget ? (
        <>
          <Text text="This device will forget the account, along with the listening history kept in this browser. Your account and profile stay on the server." />
          <Button variant="secondary" text="Yes, forget it" icon="trash" onClick={onForget} />
          <Button variant="secondary" text="Cancel" onClick={() => setIsConfirmingForget(false)} />
        </>
      ) : (
        <Button variant="secondary" text="Forget on this device" icon="trash" onClick={() => setIsConfirmingForget(true)} />
      )}
    </div>
  );
}

export default ProfileEditor;
