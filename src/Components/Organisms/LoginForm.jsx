import { useState } from 'react';
import Text from '../Atoms/generalText.jsx';
import Button from '../Atoms/generalbutton.jsx';
import TextField from '../Atoms/generalTextField.jsx';
import ProfileAvatar from '../Atoms/ProfileAvatar.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import PasswordField from '../Molecules/PasswordField.jsx';
import ProfileFields from '../Molecules/ProfileFields.jsx';
import LoginSkeleton from '../Molecules/LoginSkeleton.jsx';
import { DEFAULT_AVATAR_ID, GUEST_CREDENTIALS } from '../../config/authConfig.js';
import { validateDisplayName, validatePassword, validateUsername } from '../../utils/credentialRules.js';
import { useHasVault } from '../../hooks/useHasVault.js';
import { MIN_VAULT_SECRET_LENGTH, isVaultAvailable } from '../../utils/vault.js';
import '../Organisms/LoginForm.css';

// Sign-in form with three modes:
// - "existing": saved profile, only asks for the password (never stored)
// - "new": username, password and profile details
// - "guest": fixed guest credentials, prefilled and read-only
function LoginForm({ mode, profile, isSubmitting, serverError, onSubmit, onBack }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [look, setLook] = useState({ displayName: '', avatarId: DEFAULT_AVATAR_ID, customImage: null });
  const [errors, setErrors] = useState({});
  const [saveVault, setSaveVault] = useState(false);
  const [vaultSecret, setVaultSecret] = useState('');

  const isGuest = mode === 'guest';
  const isExisting = mode === 'existing';
  // Profiles with a quick-access passcode use it by default, but can fall back to the password
  const [usePassword, setUsePassword] = useState(false);
  const hasPasscode = useHasVault(profile?.accountId);
  const isQuickLogin = isExisting && hasPasscode && isVaultAvailable() && !usePassword;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    if (isGuest) {
      onSubmit({});
      return;
    }

    if (isQuickLogin) {
      const secretError = vaultSecret ? '' : 'Enter your quick-access passcode.';
      setErrors({ vaultSecret: secretError });
      if (secretError) return;
      const secret = vaultSecret;
      setVaultSecret('');
      await onSubmit({ vault: true, secret, remember });
      return;
    }

    const nextErrors = {
      vaultSecret:
        saveVault && vaultSecret.length < MIN_VAULT_SECRET_LENGTH
          ? `The quick-access passcode needs at least ${MIN_VAULT_SECRET_LENGTH} characters.`
          : '',
      username: isExisting ? '' : validateUsername(username),
      password: validatePassword(password),
      displayName: isExisting ? '' : validateDisplayName(look.displayName),
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    const values = {
      username: isExisting ? profile.username : username.trim(),
      password,
      remember,
      vaultSecret: saveVault ? vaultSecret : undefined,
      ...(isExisting ? {} : look),
    };
    // Secrets are cleared from the form as soon as they are submitted, whatever the outcome
    setPassword('');
    setVaultSecret('');
    await onSubmit(values);
  };

  if (isSubmitting) {
    return (
      <div className="login-form login-form-loading">
        <LoginSkeleton message={isGuest ? 'Signing in as guest…' : 'Checking credentials…'} />
      </div>
    );
  }

  return (
    <form className="login-form" onSubmit={handleSubmit} noValidate>
      <div className="login-form-header">
        <IconButton icon="chevron-left" label="Back to profiles" onClick={onBack} />
        <Text
          text={isGuest ? 'Continue as guest' : isExisting ? `Hi, ${profile.displayName}` : 'Add account'}
          variant="section"
        />
      </div>

      {isExisting && (
        <div className="login-form-profile">
          <ProfileAvatar avatarId={profile.avatarId} customImage={profile.customImage} name="" size={72} />
          <Text text="Enter your Navidrome password to continue." />
        </div>
      )}

      {isGuest && (
        <Text text="The guest credentials are prefilled and can't be changed." />
      )}

      {mode === 'new' && (
        <ProfileFields
          displayName={look.displayName}
          avatarId={look.avatarId}
          customImage={look.customImage}
          nameError={errors.displayName}
          onChange={(changes) => setLook((current) => ({ ...current, ...changes }))}
        />
      )}

      <TextField
        id="login-username"
        label="Username"
        name="username"
        autoComplete="username"
        value={isGuest ? GUEST_CREDENTIALS.username : isExisting ? profile.username : username}
        onChange={setUsername}
        readOnly={isGuest || isExisting}
        error={errors.username}
        maxLength={64}
        autoFocus={mode === 'new'}
      />

      {isQuickLogin ? (
        <>
          <PasswordField
            id="login-quick-secret"
            label="Quick-access passcode"
            value={vaultSecret}
            onChange={setVaultSecret}
            error={errors.vaultSecret}
            autoFocus
          />
          <button type="button" className="login-form-link" onClick={() => setUsePassword(true)}>
            Use my Navidrome password
          </button>
        </>
      ) : (
        <PasswordField
          id="login-password"
          value={isGuest ? GUEST_CREDENTIALS.password : password}
          onChange={setPassword}
          readOnly={isGuest}
          error={errors.password}
          autoFocus={isExisting}
        />
      )}

      {!isGuest && !isQuickLogin && isVaultAvailable() && (
        <>
          <label className="login-form-remember">
            <input type="checkbox" checked={saveVault} onChange={(event) => setSaveVault(event.target.checked)} />
            <span>Save my password encrypted with a quick-access passcode</span>
          </label>
          {saveVault && (
            <PasswordField
              id="login-vault-secret"
              label={`Quick-access passcode (at least ${MIN_VAULT_SECRET_LENGTH} characters)`}
              value={vaultSecret}
              onChange={setVaultSecret}
              error={errors.vaultSecret}
            />
          )}
        </>
      )}

      {!isGuest && (
        <label className="login-form-remember">
          <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
          <span>Keep me signed in on this device</span>
        </label>
      )}

      {serverError && (
        <p className="login-form-error" role="alert">
          {serverError}
        </p>
      )}

      <Button submit variant="primary" text={isGuest ? 'Continue as guest' : 'Sign in'} icon="lock" />
    </form>
  );
}

export default LoginForm;
