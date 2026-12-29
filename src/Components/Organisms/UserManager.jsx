import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Button from '../Atoms/generalbutton.jsx';
import Text from '../Atoms/generalText.jsx';
import TextField from '../Atoms/generalTextField.jsx';
import Toggle from '../Atoms/generalToggle.jsx';
import PasswordField from '../Molecules/PasswordField.jsx';
import { createUser, deleteUser, getUsers, updateUser } from '../../services/adminService.js';
import { useAuth } from '../../hooks/useAuth.js';
import { getAccountId } from '../../utils/accountStorage.js';
import { validateUsername } from '../../utils/credentialRules.js';
import '../Organisms/AdminPanels.css';

const MIN_PASSWORD_LENGTH = 8;
const formatDate = (time) => new Date(time).toLocaleDateString('en', { dateStyle: 'medium' });

const describe = ({ plays, lastPlayed, hasPassword }) => {
  if (!hasPassword) return "Can't sign in yet: set a password for this account.";
  if (!plays) return 'No plays yet';
  return `${plays.toLocaleString('en')} play${plays === 1 ? '' : 's'}${lastPlayed ? `, the latest on ${formatDate(lastPlayed)}` : ''}`;
};

const validatePassword = (password) =>
  [...password].length < MIN_PASSWORD_LENGTH ? `Use at least ${MIN_PASSWORD_LENGTH} characters.` : '';

function NewUserForm({ onSubmit, onCancel, isBusy }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [errors, setErrors] = useState({});

  const handleSubmit = (event) => {
    event.preventDefault();
    const found = { username: validateUsername(username), password: validatePassword(password) };
    setErrors(found);
    if (!found.username && !found.password) onSubmit({ username: username.trim(), password, isAdmin });
  };

  return (
    <form className="stats-panel admin-form" onSubmit={handleSubmit} aria-label="New user">
      <TextField id="new-username" label="Username" value={username} onChange={setUsername} error={errors.username} autoComplete="off" maxLength={64} autoFocus />
      <PasswordField id="new-password" value={password} onChange={setPassword} error={errors.password} autoComplete="new-password" />
      <div className="admin-form-toggle">
        <Text text="Administrator: can manage users and scan the library" />
        <Toggle label="Administrator" checked={isAdmin} onChange={setIsAdmin} />
      </div>
      <div className="admin-actions">
        <Button text="Create user" variant="primary" submit disabled={isBusy} />
        <Button text="Cancel" onClick={onCancel} />
      </div>
    </form>
  );
}

function PasswordForm({ user, isSelf, onSubmit, onCancel, isBusy }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();
    const found = validatePassword(password);
    setError(found);
    if (!found) onSubmit(password);
  };

  return (
    <form className="admin-form" onSubmit={handleSubmit} aria-label={`New password for ${user.username}`}>
      <PasswordField id="user-password" label="New password" value={password} onChange={setPassword} error={error} autoComplete="new-password" autoFocus />
      <Text text={isSelf ? 'Your other devices will be signed out.' : 'Every device using this account will be signed out.'} />
      <div className="admin-actions">
        <Button text="Save password" variant="primary" submit disabled={isBusy} />
        <Button text="Cancel" onClick={onCancel} />
      </div>
    </form>
  );
}

function UserManager() {
  const { activeProfile } = useAuth();
  const { data: users, error, isPending, refetch } = useQuery({ queryKey: ['admin', 'users'], queryFn: getUsers, staleTime: 0 });
  const [openForm, setOpenForm] = useState(null); // 'new' | id of the user whose password is being changed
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

  const handleRole = (user) =>
    run(
      () => updateUser(user.id, { isAdmin: !user.isAdmin }),
      user.isAdmin
        ? `${user.username} is no longer an administrator.`
        : `${user.username} is now an administrator. They will see this page the next time they sign in.`,
    );

  const handleDelete = (user) => {
    if (!window.confirm(`Delete "${user.username}" with their plays, favorites and playlists? This can't be undone.`)) return;
    run(() => deleteUser(user.id), `${user.username} was deleted.`);
  };

  if (isPending) return <Text text="Loading users…" />;
  if (error) return <Text text={error.message} />;

  return (
    <div className="admin-panel">
      {openForm === 'new' ? (
        <NewUserForm
          isBusy={isBusy}
          onCancel={() => showForm(null)}
          onSubmit={(user) => run(() => createUser(user), `${user.username} can now sign in.`)}
        />
      ) : (
        <div>
          <Button text="New user" variant="primary" icon="plus" onClick={() => showForm('new')} />
        </div>
      )}

      <p className={`admin-status${status.isError ? ' is-error' : ''}`} aria-live="polite">
        {status.text}
      </p>

      <ul className="admin-list">
        {users.map((user) => {
          const isSelf = getAccountId(user.username) === activeProfile.accountId;
          return (
            <li key={user.id} className="admin-user">
              <div className="admin-user-row">
                <div className="admin-user-text">
                  <span className="admin-user-name">
                    {user.username}
                    {isSelf && <span className="admin-tag">You</span>}
                    {user.isAdmin && <span className="admin-tag">Administrator</span>}
                  </span>
                  <Text text={describe(user)} />
                </div>
                <div className="admin-actions">
                  <Button text="Set password" disabled={isBusy} onClick={() => showForm(user.id)} />
                  {!isSelf && (
                    <>
                      <Button text={user.isAdmin ? 'Remove administrator' : 'Make administrator'} disabled={isBusy} onClick={() => handleRole(user)} />
                      <Button text="Delete" icon="trash" disabled={isBusy} onClick={() => handleDelete(user)} />
                    </>
                  )}
                </div>
              </div>
              {openForm === user.id && (
                <PasswordForm
                  user={user}
                  isSelf={isSelf}
                  isBusy={isBusy}
                  onCancel={() => showForm(null)}
                  onSubmit={(password) => run(() => updateUser(user.id, { password }), `The password of ${user.username} was changed.`)}
                />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default UserManager;
