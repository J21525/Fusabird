import { useState } from 'react';
import Text from '../Atoms/generalText.jsx';
import Button from '../Atoms/generalbutton.jsx';
import TextField from '../Atoms/generalTextField.jsx';
import ProfileAvatar from '../Atoms/ProfileAvatar.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import PasswordField from '../Molecules/PasswordField.jsx';
import LoadingBird from '../Molecules/LoadingBird.jsx';
import { GUEST_CREDENTIALS } from '../../config/authConfig.js';
import { validatePassword, validateUsername } from '../../utils/credentialRules.js';
import { useHasVault } from '../../hooks/useHasVault.js';
import { MIN_VAULT_SECRET_LENGTH, isVaultAvailable } from '../../utils/vault.js';
import { t } from '../../i18n/index.js';
import '../Organisms/LoginForm.css';

// Sign-in form with three modes:
// - "existing": saved profile, only asks for the password (never stored)
// - "new": another account of the server, with username and password
// - "guest": fixed guest credentials, prefilled and read-only
function LoginForm({ mode, profile, isSubmitting, serverError, onSubmit, onBack }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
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
      const secretError = vaultSecret ? '' : t('Enter your quick-access passcode.');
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
          ? t('The quick-access passcode needs at least {count} characters.', { count: MIN_VAULT_SECRET_LENGTH })
          : '',
      username: isExisting ? '' : validateUsername(username),
      password: validatePassword(password),
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    const values = {
      username: isExisting ? profile.username : username.trim(),
      password,
      remember,
      vaultSecret: saveVault ? vaultSecret : undefined,
    };
    // Secrets are cleared from the form as soon as they are submitted, whatever the outcome
    setPassword('');
    setVaultSecret('');
    await onSubmit(values);
  };

  if (isSubmitting) {
    return (
      <div className="login-form login-form-loading">
        <LoadingBird message={isGuest ? t('Signing in as guest') : t('Signing in')} />
      </div>
    );
  }

  return (
    <form className="login-form" onSubmit={handleSubmit} noValidate>
      <div className="login-form-header">
        <IconButton icon="chevron-left" label={t('Back to accounts')} onClick={onBack} />
        <Text
          text={isGuest ? t('Continue as guest') : isExisting ? `Hi, ${profile.username}` : t('Sign in')}
          variant="section"
        />
      </div>

      {isExisting && (
        <div className="login-form-profile">
          <ProfileAvatar avatarId={profile.avatarId} customImage={profile.customImage} name="" size={72} />
          <Text text={t('Enter your password to continue.')} />
        </div>
      )}

      {isGuest && (
        <Text text={t("The guest credentials are prefilled and can't be changed.")} />
      )}

      {mode === 'new' && <Text text={t("Accounts are created by the server's administrator. Ask them if you don't have one.")} />}

      <TextField
        id="login-username"
        label={t('Username')}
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
            label={t('Quick-access passcode')}
            value={vaultSecret}
            onChange={setVaultSecret}
            error={errors.vaultSecret}
            autoFocus
          />
          <button type="button" className="login-form-link" onClick={() => setUsePassword(true)}>
            {t('Use my password')}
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
            <span>{t('Save my password encrypted with a quick-access passcode')}</span>
          </label>
          {saveVault && (
            <PasswordField
              id="login-vault-secret"
              label={t('Quick-access passcode (at least {count} characters)', { count: MIN_VAULT_SECRET_LENGTH })}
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
          <span>{t('Keep me signed in on this device')}</span>
        </label>
      )}

      {serverError && (
        <p className="login-form-error" role="alert">
          {serverError}
        </p>
      )}

      <Button submit variant="primary" text={isGuest ? t('Continue as guest') : t('Sign in')} icon="lock" />
    </form>
  );
}

export default LoginForm;
