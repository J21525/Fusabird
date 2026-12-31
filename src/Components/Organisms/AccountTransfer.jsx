import { useRef, useState } from 'react';
import Button from '../Atoms/generalbutton.jsx';
import SettingRow from '../Molecules/SettingRow.jsx';
import { createBackup, readBackup, restoreBackup } from '../../services/accountBackup.js';
import { useAuth } from '../../hooks/useAuth.js';
import { formatDate, plural, t } from '../../i18n/index.js';
import '../Organisms/AccountTransfer.css';

const describe = (backup, activeProfile) => {
  const owner = backup.profile ? `@${backup.profile.username}` : t('an unknown account');
  return [
    t('Backup of {owner}.', { owner }),
    backup.createdAt && t('Saved on {date}.', { date: formatDate(backup.createdAt, { dateStyle: 'long' }) }),
    plural(backup.history.length, 'It has {count} play.', 'It has {count} plays.'),
    t('It replaces the profile, photos and settings of {account}, and adds the plays to your history.', { account: `@${activeProfile.username}` }),
  ].filter(Boolean).join(' ');
};

const describeResult = ({ plays, missingSongs }) => {
  return [
    plural(plays, 'Restored, with {count} play.', 'Restored, with {count} plays.'),
    missingSongs > 0 && plural(missingSongs, '{count} song is not in this library. Its plays still count in your statistics.', '{count} songs are not in this library. Their plays still count in your statistics.'),
    t('Reload to see the changes.'),
  ].filter(Boolean).join(' ');
};

// Downloads the account's local data and restores it in another browser or address
function AccountTransfer() {
  const { activeProfile } = useAuth();
  const inputRef = useRef(null);
  const [step, setStep] = useState({ name: 'idle' }); // idle | ready { backup } | working | done { result }
  const [error, setError] = useState('');

  const handleDownload = async () => {
    setError('');
    try {
      const url = URL.createObjectURL(await createBackup(activeProfile));
      const link = document.createElement('a');
      link.href = url;
      link.download = `fusabird-${activeProfile.accountId}-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setError(t("The file couldn't be created. Try again."));
    }
  };

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    try {
      setStep({ name: 'ready', backup: await readBackup(file) });
    } catch (caught) {
      setStep({ name: 'idle' });
      setError(caught.message);
    }
  };

  const handleRestore = async () => {
    const { backup } = step;
    setStep({ name: 'working' });
    try {
      setStep({ name: 'done', result: await restoreBackup(backup, activeProfile) });
    } catch {
      setStep({ name: 'ready', backup });
      setError(t("The backup couldn't be restored. Check the connection to the server and try again."));
    }
  };

  return (
    <>
      <SettingRow
        title={t('Download my data')}
        description={t("Saves your listening history, profile, settings and photos to a file. Use it as a backup or to move to another Fusabird server. Passwords aren't included.")}
      >
        <Button text={t('Download')} onClick={handleDownload} />
      </SettingRow>
      <SettingRow title={t('Restore my data')} description={t("Loads a file downloaded from Fusabird into the account you're using now.")}>
        <Button text={t('Choose file')} disabled={step.name === 'working' || step.name === 'done'} onClick={() => inputRef.current?.click()} />
        <input ref={inputRef} type="file" accept="application/json,.json" aria-label={t('Backup file')} hidden onChange={handleFile} />
      </SettingRow>

      <div className="account-transfer-status" aria-live="polite">
        {step.name === 'ready' && (
          <>
            <p>{describe(step.backup, activeProfile)}</p>
            <div className="account-transfer-actions">
              <Button text={t('Restore')} variant="primary" onClick={handleRestore} />
              <Button text={t('Cancel')} onClick={() => setStep({ name: 'idle' })} />
            </div>
          </>
        )}
        {step.name === 'working' && <p>{t('Restoring and matching your plays to this library…')}</p>}
        {step.name === 'done' && (
          <>
            <p>{describeResult(step.result)}</p>
            <div className="account-transfer-actions">
              <Button text={t('Reload')} variant="primary" onClick={() => window.location.reload()} />
            </div>
          </>
        )}
        {error && <p className="account-transfer-error">{error}</p>}
      </div>
    </>
  );
}

export default AccountTransfer;
