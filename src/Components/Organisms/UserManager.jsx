import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Button from '../Atoms/generalbutton.jsx';
import Text from '../Atoms/generalText.jsx';
import TextField from '../Atoms/generalTextField.jsx';
import Toggle from '../Atoms/generalToggle.jsx';
import LanguageSelect from '../Molecules/LanguageSelect.jsx';
import PasswordField from '../Molecules/PasswordField.jsx';
import SettingRow from '../Molecules/SettingRow.jsx';
import UserData from './UserData.jsx';
import UserPermissions from './UserPermissions.jsx';
import { createUser, deleteUser, getSignInOptions, getUsers, updateSignInOptions, updateUser } from '../../services/adminService.js';
import { GUEST_PROFILE } from '../../config/authConfig.js';
import { useAuth } from '../../hooks/useAuth.js';
import { getAccountId } from '../../utils/accountStorage.js';
import { validateNewPassword, validateUsername } from '../../utils/credentialRules.js';
import { formatDate, plural, t } from '../../i18n/index.js';
import '../Organisms/AdminPanels.css';
import '../Organisms/StatsView.css';

const OPTIONS_KEY = ['admin', 'sign-in'];

const describe = ({ plays, lastPlayed, hasPassword }) => {
  if (!hasPassword) return t("Can't sign in yet: set a password for this account.");
  if (!plays) return t('No plays yet');
  if (!lastPlayed) return plural(plays, '{count} play', '{count} plays');
  return plural(plays, '{count} play, on {date}', '{count} plays, the latest on {date}', { date: formatDate(lastPlayed, { dateStyle: 'medium' }) });
};

// The language of an account is in its own settings
function SignInLanguage() {
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const { data } = useQuery({ queryKey: OPTIONS_KEY, queryFn: getSignInOptions, staleTime: 0 });
  if (!data) return null;

  const handleChange = async (value) => {
    setError('');
    try {
      queryClient.setQueryData(OPTIONS_KEY, await updateSignInOptions({ language: value === 'auto' ? null : value }));
    } catch (caught) {
      setError(caught.message);
    }
  };

  return (
    <section className="stats-panel">
      <SettingRow title={t('Language of the sign-in screen')} description={t('Each user chooses the language of their account in its settings.')}>
        <LanguageSelect value={data.language} onChange={handleChange} label={t('Language of the sign-in screen')} />
      </SettingRow>
      {error && <p className="admin-status is-error" role="alert">{error}</p>}
    </section>
  );
}

function NewUserForm({ onSubmit, onCancel, isBusy }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [errors, setErrors] = useState({});

  const handleSubmit = (event) => {
    event.preventDefault();
    const found = { username: validateUsername(username), password: validateNewPassword(password) };
    setErrors(found);
    if (!found.username && !found.password) onSubmit({ username: username.trim(), password, isAdmin });
  };

  return (
    <form className="stats-panel admin-form" onSubmit={handleSubmit} aria-label={t('New user')}>
      <TextField id="new-username" label={t('Username')} value={username} onChange={setUsername} error={errors.username} autoComplete="off" maxLength={64} autoFocus />
      <PasswordField id="new-password" value={password} onChange={setPassword} error={errors.password} autoComplete="new-password" />
      <div className="admin-form-toggle">
        <Text text={t('Administrator: can manage users and scan the library')} />
        <Toggle label={t('Administrator')} checked={isAdmin} onChange={setIsAdmin} />
      </div>
      <div className="admin-actions">
        <Button text={t('Create user')} variant="primary" submit disabled={isBusy} />
        <Button text={t('Cancel')} onClick={onCancel} />
      </div>
    </form>
  );
}

function PasswordForm({ user, isSelf, onSubmit, onCancel, isBusy }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();
    const found = validateNewPassword(password);
    setError(found);
    if (!found) onSubmit(password);
  };

  return (
    <form className="admin-form" onSubmit={handleSubmit} aria-label={t('New password for {name}', { name: user.username })}>
      <PasswordField id="user-password" label={t('New password')} value={password} onChange={setPassword} error={error} autoComplete="new-password" autoFocus />
      <Text text={isSelf ? t('Your other devices will be signed out.') : t('Every device using this account will be signed out.')} />
      <div className="admin-actions">
        <Button text={t('Save password')} variant="primary" submit disabled={isBusy} />
        <Button text={t('Cancel')} onClick={onCancel} />
      </div>
    </form>
  );
}

function UserManager() {
  const { activeProfile } = useAuth();
  const { data: users, error, isPending, refetch } = useQuery({ queryKey: ['admin', 'users'], queryFn: getUsers, staleTime: 0 });
  const [openForm, setOpenForm] = useState(null); // 'new' | { id, name: 'password' | 'permissions' | 'data' }
  const [isBusy, setIsBusy] = useState(false);
  const [status, setStatus] = useState({ text: '', isError: false });

  const showForm = (form) => {
    setOpenForm(form);
    setStatus({ text: '', isError: false });
  };

  // The result is announced once the list shows it
  const run = async (action, success) => {
    setIsBusy(true);
    setStatus({ text: '', isError: false });
    let result = { text: success, isError: false };
    try {
      await action();
      setOpenForm(null);
    } catch (caught) {
      result = { text: caught.message, isError: true };
    }
    await refetch();
    setIsBusy(false);
    setStatus(result);
  };

  // The panel stays open: there are several to change
  const handlePermissions = async (user, permissions) => {
    setIsBusy(true);
    setStatus({ text: '', isError: false });
    try {
      await updateUser(user.id, { permissions });
    } catch (caught) {
      setStatus({ text: caught.message, isError: true });
    }
    await refetch();
    setIsBusy(false);
  };

  const handleRole = (user) =>
    run(
      () => updateUser(user.id, { isAdmin: !user.isAdmin }),
      user.isAdmin
        ? t('{name} is no longer an administrator.', { name: user.username })
        : t('{name} is now an administrator. They will see this page the next time they sign in.', { name: user.username }),
    );

  const handleDelete = (user) => {
    if (!window.confirm(t("Delete “{name}” with their plays, favorites and playlists? This can't be undone.", { name: user.username }))) return;
    run(() => deleteUser(user.id), t('{name} was deleted.', { name: user.username }));
  };

  if (isPending) return <Text text={t('Loading users…')} />;
  if (error) return <Text text={error.message} />;

  return (
    <div className="admin-panel">
      {openForm === 'new' ? (
        <NewUserForm
          isBusy={isBusy}
          onCancel={() => showForm(null)}
          onSubmit={(user) => run(() => createUser(user), t('{name} can now sign in.', { name: user.username }))}
        />
      ) : (
        <div>
          <Button text={t('New user')} variant="primary" icon="plus" onClick={() => showForm('new')} />
        </div>
      )}

      <p className={`admin-status${status.isError ? ' is-error' : ''}`} aria-live="polite">
        {status.text}
      </p>

      <ul className="admin-list">
        {users.map((user) => {
          const accountId = getAccountId(user.username);
          const isSelf = accountId === activeProfile.accountId;
          const isOpen = (name) => openForm?.id === user.id && openForm.name === name;
          return (
            <li key={user.id} className="admin-user">
              <div className="admin-user-row">
                <div className="admin-user-text">
                  <span className="admin-user-name">
                    {user.alias || user.username}
                    {user.alias && <span className="admin-user-login">{user.username}</span>}
                    {isSelf && <span className="admin-tag">{t('You')}</span>}
                    {user.isAdmin && <span className="admin-tag">{t('Administrator')}</span>}
                  </span>
                  <Text text={describe(user)} />
                </div>
                <div className="admin-actions">
                  <Button text={t('Set password')} disabled={isBusy} onClick={() => showForm({ id: user.id, name: 'password' })} />
                  {!user.isAdmin && (
                    <Button text={t('Permissions')} disabled={isBusy} expanded={isOpen('permissions')} onClick={() => showForm(isOpen('permissions') ? null : { id: user.id, name: 'permissions' })} />
                  )}
                  {accountId !== GUEST_PROFILE.accountId && (
                    <Button text={t('Data')} disabled={isBusy} expanded={isOpen('data')} onClick={() => showForm(isOpen('data') ? null : { id: user.id, name: 'data' })} />
                  )}
                  {!isSelf && (
                    <>
                      <Button text={user.isAdmin ? t('Remove administrator') : t('Make administrator')} disabled={isBusy} onClick={() => handleRole(user)} />
                      <Button text={t('Delete')} icon="trash" disabled={isBusy} onClick={() => handleDelete(user)} />
                    </>
                  )}
                </div>
              </div>
              {isOpen('permissions') && !user.isAdmin && (
                <UserPermissions
                  user={user}
                  isGuest={accountId === GUEST_PROFILE.accountId}
                  isBusy={isBusy}
                  onChange={(permissions) => handlePermissions(user, permissions)}
                />
              )}
              {isOpen('data') && <UserData user={user} isSelf={isSelf} onRestored={refetch} />}
              {isOpen('password') && (
                <PasswordForm
                  user={user}
                  isSelf={isSelf}
                  isBusy={isBusy}
                  onCancel={() => showForm(null)}
                  onSubmit={(password) => run(() => updateUser(user.id, { password }), t('The password of {name} was changed.', { name: user.username }))}
                />
              )}
            </li>
          );
        })}
      </ul>

      <SignInLanguage />
    </div>
  );
}

export default UserManager;
