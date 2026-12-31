import { useState } from 'react';
import Button from '../Atoms/generalbutton.jsx';
import Text from '../Atoms/generalText.jsx';
import PasswordField from '../Molecules/PasswordField.jsx';
import SettingRow from '../Molecules/SettingRow.jsx';
import { changePassword } from '../../services/accountService.js';
import { useAuth } from '../../hooks/useAuth.js';
import { validateNewPassword, validatePassword } from '../../utils/credentialRules.js';
import { hasVault } from '../../utils/vault.js';
import { t } from '../../i18n/index.js';
import '../Organisms/AdminPanels.css';

function ChangePassword() {
  const { activeProfile, removeVault } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState({ text: '', isError: false });
  const [isBusy, setIsBusy] = useState(false);

  const toggle = (open) => {
    setIsOpen(open);
    setCurrent('');
    setNext('');
    setErrors({});
    setStatus({ text: '', isError: false });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const found = { current: validatePassword(current), next: validateNewPassword(next) };
    setErrors(found);
    setStatus({ text: '', isError: false });
    if (found.current || found.next) return;

    setIsBusy(true);
    try {
      await changePassword(current, next);
      // The quick-access passcode unlocks a copy of the old password, which no longer works
      const hadVault = hasVault(activeProfile.accountId);
      if (hadVault) removeVault(activeProfile.accountId);
      toggle(false);
      setStatus({
        text: [t('Password changed.'), hadVault && t('Your quick-access passcode was removed: you can create a new one the next time you sign in.')].filter(Boolean).join(' '),
        isError: false,
      });
    } catch (caught) {
      setStatus({ text: caught.message, isError: true });
    }
    setIsBusy(false);
  };

  return (
    <>
      <SettingRow title={t('Password')} description={t('Changing it signs you out on your other devices. Other music apps will need the new one.')}>
        {!isOpen && <Button text={t('Change password')} icon="lock" onClick={() => toggle(true)} />}
      </SettingRow>
      {isOpen && (
        <form className="admin-form password-form" onSubmit={handleSubmit} aria-label={t('Change password')}>
          <PasswordField id="current-password" label={t('Current password')} value={current} onChange={setCurrent} error={errors.current} autoFocus />
          <PasswordField id="next-password" label={t('New password')} value={next} onChange={setNext} error={errors.next} autoComplete="new-password" />
          <Text text={t('Use the eye button to check the new password before saving.')} />
          <div className="admin-actions">
            <Button text={t('Save password')} variant="primary" submit disabled={isBusy} />
            <Button text={t('Cancel')} onClick={() => toggle(false)} />
          </div>
        </form>
      )}
      <p className={`admin-status password-status${status.isError ? ' is-error' : ''}`} aria-live="polite">
        {status.text}
      </p>
    </>
  );
}

export default ChangePassword;
