import { useRef, useState } from 'react';
import Button from '../Atoms/generalbutton.jsx';
import SettingRow from '../Molecules/SettingRow.jsx';
import { createBackup, readBackup, restoreBackup } from '../../services/accountBackup.js';
import { useAuth } from '../../hooks/useAuth.js';
import '../Organisms/AccountTransfer.css';

const plural = (count, word) => `${count.toLocaleString('en')} ${word}${count === 1 ? '' : 's'}`;

const describe = (backup, activeProfile) => {
  const owner = backup.profile ? `@${backup.profile.username}` : 'an unknown account';
  const date = backup.createdAt ? `, saved on ${new Date(backup.createdAt).toLocaleDateString('en', { dateStyle: 'long' })}` : '';
  return `Backup of ${owner}${date}, with ${plural(backup.history.length, 'play')}. It replaces the profile, photos and settings of @${activeProfile.username}, and adds the plays to the ones in this browser.`;
};

const describeResult = ({ plays, missingSongs }) => {
  const missing = missingSongs > 0 ? ` Not found in this library: ${plural(missingSongs, 'song')}. Their plays still count in your statistics.` : '';
  return `Restored, with ${plural(plays, 'play')}.${missing} Reload to see the changes.`;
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
      link.download = `mixvault-${activeProfile.accountId}-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setError("The file couldn't be created. Try again.");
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
      setError("The backup couldn't be restored. Check the connection to the server and try again.");
    }
  };

  return (
    <>
      <SettingRow
        title="Download my data"
        description="Saves your listening history, profile, settings and photos to a file. The history is only kept in this browser, so use it as a backup or to move to another one. Passwords aren't included."
      >
        <Button text="Download" onClick={handleDownload} />
      </SettingRow>
      <SettingRow title="Restore my data" description="Loads a file downloaded from MixVault into the account you're using now.">
        <Button text="Choose file" disabled={step.name === 'working' || step.name === 'done'} onClick={() => inputRef.current?.click()} />
        <input ref={inputRef} type="file" accept="application/json,.json" aria-label="Backup file" hidden onChange={handleFile} />
      </SettingRow>

      <div className="account-transfer-status" aria-live="polite">
        {step.name === 'ready' && (
          <>
            <p>{describe(step.backup, activeProfile)}</p>
            <div className="account-transfer-actions">
              <Button text="Restore" variant="primary" onClick={handleRestore} />
              <Button text="Cancel" onClick={() => setStep({ name: 'idle' })} />
            </div>
          </>
        )}
        {step.name === 'working' && <p>Restoring and matching your plays to this library…</p>}
        {step.name === 'done' && (
          <>
            <p>{describeResult(step.result)}</p>
            <div className="account-transfer-actions">
              <Button text="Reload" variant="primary" onClick={() => window.location.reload()} />
            </div>
          </>
        )}
        {error && <p className="account-transfer-error">{error}</p>}
      </div>
    </>
  );
}

export default AccountTransfer;
