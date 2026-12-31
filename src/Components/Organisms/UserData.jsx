import { useRef, useState } from 'react';
import Button from '../Atoms/generalbutton.jsx';
import SettingRow from '../Molecules/SettingRow.jsx';
import { createBackup, readBackup, restoreBackup } from '../../services/accountBackup.js';
import { getAccountId } from '../../utils/accountStorage.js';
import { formatDate, plural, t } from '../../i18n/index.js';
import '../Organisms/UserData.css';

const describe = (backup, user) =>
  [
    t('Backup of {owner}.', { owner: backup.profile ? `@${backup.profile.username}` : t('an unknown account') }),
    backup.createdAt && t('Saved on {date}.', { date: formatDate(backup.createdAt, { dateStyle: 'long' }) }),
    plural(backup.history.length, 'It has {count} play.', 'It has {count} plays.'),
    t('It replaces the profile, photos and settings of {account}, and adds the plays to their history.', { account: `@${user.username}` }),
  ]
    .filter(Boolean)
    .join(' ');

const describeResult = ({ plays, missing }, isSelf) =>
  [
    plural(plays - missing, 'Restored, with {count} play.', 'Restored, with {count} plays.'),
    missing > 0 && plural(missing, '{count} play was left out: its song is not in this library.', '{count} plays were left out: their songs are not in this library.'),
    isSelf ? t('Reload to see the changes.') : t('They will see it the next time they open Fusabird.'),
  ]
    .filter(Boolean)
    .join(' ');

// Downloads the data of an account and restores it, here or in another server. Only for administrators
function UserData({ user, isSelf, onRestored }) {
  const inputRef = useRef(null);
  const [step, setStep] = useState({ name: 'idle' }); // idle | downloading | ready { backup } | restoring | done { result }
  const [error, setError] = useState('');
  const isBusy = step.name === 'downloading' || step.name === 'restoring';

  const handleDownload = async () => {
    setError('');
    setStep({ name: 'downloading' });
    try {
      const url = URL.createObjectURL(await createBackup(user, isSelf));
      const link = document.createElement('a');
      link.href = url;
      link.download = `fusabird-${getAccountId(user.username)}-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (caught) {
      setError(caught.message);
    }
    setStep({ name: 'idle' });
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
    setError('');
    setStep({ name: 'restoring' });
    try {
      setStep({ name: 'done', result: await restoreBackup(backup, user, isSelf) });
      onRestored();
    } catch (caught) {
      setStep({ name: 'ready', backup });
      setError(caught.message);
    }
  };

  return (
    <div className="user-data" role="group" aria-label={t('Data of {name}', { name: user.username })}>
      <SettingRow
        title={t('Download their data')}
        description={t("Saves the listening history, profile, settings and photos to a file. Use it as a backup or to move the account to another Fusabird server. Passwords aren't included.")}
      >
        <Button text={t('Download')} disabled={isBusy} onClick={handleDownload} />
      </SettingRow>
      <SettingRow title={t('Restore their data')} description={t('Loads a file downloaded from Fusabird into this account.')}>
        <Button text={t('Choose file')} disabled={isBusy} onClick={() => inputRef.current?.click()} />
        <input ref={inputRef} type="file" accept="application/json,.json" aria-label={t('Backup file')} hidden onChange={handleFile} />
      </SettingRow>

      <div className="user-data-status" aria-live="polite">
        {step.name === 'downloading' && <p>{t('Preparing the file…')}</p>}
        {step.name === 'ready' && (
          <>
            <p>{describe(step.backup, user)}</p>
            <div className="admin-actions">
              <Button text={t('Restore')} variant="primary" onClick={handleRestore} />
              <Button text={t('Cancel')} onClick={() => setStep({ name: 'idle' })} />
            </div>
          </>
        )}
        {step.name === 'restoring' && <p>{t('Restoring and matching the plays to this library…')}</p>}
        {step.name === 'done' && (
          <>
            <p>{describeResult(step.result, isSelf)}</p>
            {isSelf && <Button text={t('Reload')} variant="primary" onClick={() => window.location.reload()} />}
          </>
        )}
        {error && <p className="user-data-error">{error}</p>}
      </div>
    </div>
  );
}

export default UserData;
