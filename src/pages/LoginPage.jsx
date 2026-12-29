import { useState } from 'react';
import { APP_NAME } from '../config/appInfo.js';
import BrandMark from '../Components/Atoms/BrandMark.jsx';
import LoginForm from '../Components/Organisms/LoginForm.jsx';
import ProfileEditor from '../Components/Organisms/ProfileEditor.jsx';
import ProfileSelector from '../Components/Organisms/ProfileSelector.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { isConnectionInsecure } from '../utils/credentialRules.js';
import '../pages/LoginPage.css';

// Sign-in screen. Views: select | existing | new | guest | edit
function LoginPage() {
  const { profiles, endReason, signIn, signInWithVault, removeVault, signInAsGuest, updateProfile, forgetProfile } = useAuth();
  const [view, setView] = useState({ name: 'select' });
  const [isEditing, setIsEditing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const goTo = (nextView) => {
    setError('');
    setView(nextView);
  };

  const selectedProfile =
    'accountId' in view ? profiles.find((profile) => profile.accountId === view.accountId) : null;

  // If the selected profile no longer exists (e.g. it was forgotten), go back to the list
  const currentName = ['existing', 'edit'].includes(view.name) && !selectedProfile ? 'select' : view.name;

  const runSignIn = async (action) => {
    setError('');
    setIsSubmitting(true);
    try {
      await action(); // on success, AppShell replaces this screen with the app
    } catch (caught) {
      setError(caught?.message ?? 'Sign-in failed.');
      setIsSubmitting(false);
    }
  };

  const handleSelectProfile = (profile) =>
    isEditing ? goTo({ name: 'edit', accountId: profile.accountId }) : goTo({ name: 'existing', accountId: profile.accountId });

  return (
    <div className="login-page">
      <header className="login-header">
        <span className="brand">
          <BrandMark />
          <span className="text-logo">{APP_NAME}</span>
        </span>
      </header>

      <main className="login-main">
        {isConnectionInsecure() && (
          <p className="login-banner login-banner-warning" role="alert">
            This connection isn't encrypted (HTTP): your password could be visible on the network. Use HTTPS whenever possible.
          </p>
        )}
        {endReason === 'expired' && currentName === 'select' && (
          <p className="login-banner" role="status">
            Your session expired or was rejected by the server. Please sign in again.
          </p>
        )}

        {currentName === 'select' && (
          <ProfileSelector
            profiles={profiles}
            isEditing={isEditing}
            onToggleEditing={() => setIsEditing((editing) => !editing)}
            onSelectProfile={handleSelectProfile}
            onAddAccount={() => goTo({ name: 'new' })}
            onSelectGuest={() => goTo({ name: 'guest' })}
          />
        )}

        {currentName === 'existing' && (
          <LoginForm
            key={selectedProfile.accountId}
            mode="existing"
            profile={selectedProfile}
            isSubmitting={isSubmitting}
            serverError={error}
            onBack={() => goTo({ name: 'select' })}
            onSubmit={(values) =>
              runSignIn(() =>
                values.vault
                  ? signInWithVault({ accountId: selectedProfile.accountId, secret: values.secret, remember: values.remember })
                  : signIn(values),
              )
            }
          />
        )}

        {currentName === 'new' && (
          <LoginForm
            mode="new"
            isSubmitting={isSubmitting}
            serverError={error}
            onBack={() => goTo({ name: 'select' })}
            onSubmit={(values) => runSignIn(() => signIn(values))}
          />
        )}

        {currentName === 'guest' && (
          <LoginForm
            mode="guest"
            isSubmitting={isSubmitting}
            serverError={error}
            onBack={() => goTo({ name: 'select' })}
            onSubmit={() => runSignIn(signInAsGuest)}
          />
        )}

        {currentName === 'edit' && (
          <ProfileEditor
            key={selectedProfile.accountId}
            profile={selectedProfile}
            onRemoveVault={() => removeVault(selectedProfile.accountId)}
            onBack={() => goTo({ name: 'select' })}
            onSave={(changes) => {
              updateProfile(selectedProfile.accountId, changes);
              goTo({ name: 'select' });
            }}
            onForget={() => {
              forgetProfile(selectedProfile.accountId);
              goTo({ name: 'select' });
            }}
          />
        )}
      </main>
    </div>
  );
}

export default LoginPage;
