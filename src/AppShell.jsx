import { useEffect } from 'react';
import App from './App.jsx';
import { APP_NAME } from './config/appInfo.js';
import AccountGate from './Components/Organisms/AccountGate.jsx';
import LoginPage from './pages/LoginPage.jsx';
import AccountProviders from './context/AccountProviders.jsx';
import { useAuth } from './hooks/useAuth.js';
import { DEFAULT_SETTINGS } from './config/settingsOptions.js';
import { getAccountId } from './utils/accountStorage.js';
import { applySettingsToDocument } from './utils/settingsStorage.js';

// Auth gate: login screen when signed out, otherwise the app mounted with that account's settings.
function AppShell() {
  const { session } = useAuth();

  useEffect(() => {
    document.title = APP_NAME;
  }, []);

  // The login screen always uses the default look, regardless of the previous account.
  useEffect(() => {
    if (!session) applySettingsToDocument(DEFAULT_SETTINGS);
  }, [session]);

  if (!session) return <LoginPage />;

  return (
    <AccountGate key={getAccountId(session.username)}>
      <AccountProviders>
        <App />
      </AccountProviders>
    </AccountGate>
  );
}

export default AppShell;
