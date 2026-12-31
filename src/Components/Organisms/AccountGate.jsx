import { useEffect, useState } from 'react';
import LoadingBird from '../Molecules/LoadingBird.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { useHistorySync } from '../../hooks/useHistorySync.js';
import { pullAccount } from '../../services/accountSync.js';
import { followLanguage } from '../../utils/language.js';
import { syncHistory } from '../../services/historySync.js';
import { t } from '../../i18n/index.js';
import '../../pages/LoginPage.css';

const HISTORY_WAIT_MS = 3000; // past this, the app opens and the plays arrive later

// Brings the account's profile, settings and plays from the server before showing the app. If the server doesn't answer, the
// copy in this browser is used.
function AccountGate({ children }) {
  const { applyServerAccount } = useAuth();
  const [isReady, setIsReady] = useState(false);
  useHistorySync();

  useEffect(() => {
    let isCurrent = true;
    const profile = pullAccount()
      .then((account) => {
        if (isCurrent) applyServerAccount(account);
      })
      .catch((error) => console.error("The profile couldn't be loaded from the server", error));
    const history = Promise.race([syncHistory(), new Promise((resolve) => setTimeout(resolve, HISTORY_WAIT_MS))]);
    Promise.all([profile, history])
      .then(followLanguage)
      .then((isReloading) => {
        if (isCurrent && !isReloading) setIsReady(true);
      });
    return () => {
      isCurrent = false;
    };
    // Once per account: AppShell mounts this component with the account as its key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (isReady) return children;
  return (
    <div className="login-page">
      <main className="login-main">
        <LoadingBird message={t('Opening your library')} canReload />
      </main>
    </div>
  );
}

export default AccountGate;
