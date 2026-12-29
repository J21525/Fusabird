import { useEffect, useState } from 'react';
import LoginSkeleton from '../Molecules/LoginSkeleton.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { pullAccount } from '../../services/accountSync.js';
import '../../pages/LoginPage.css';
import '../Organisms/LoginForm.css';

// Brings the account's profile and settings from the server before showing the app. If the server doesn't answer, the
// copy in this browser is used.
function AccountGate({ children }) {
  const { applyServerAccount } = useAuth();
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    pullAccount()
      .then((account) => {
        if (isCurrent) applyServerAccount(account);
      })
      .catch((error) => console.error("The profile couldn't be loaded from the server", error))
      .finally(() => {
        if (isCurrent) setIsReady(true);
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
        <div className="login-form login-form-loading">
          <LoginSkeleton message="Loading your profile…" />
        </div>
      </main>
    </div>
  );
}

export default AccountGate;
