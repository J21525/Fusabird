import Toggle from '../Atoms/generalToggle.jsx';
import SettingRow from '../Molecules/SettingRow.jsx';
import { localized, t } from '../../i18n/index.js';

const PERMISSIONS = localized(() => [
  { name: 'createPlaylists', title: t('Create playlists') },
  { name: 'sharePlaylists', title: t('Share playlists with other people'), description: t('It also lets them see the names of the users of this server.'), notGuest: true },
  { name: 'publishPlaylists', title: t('Make playlists public'), notGuest: true },
]);

// What a user may do. Administrators can do everything.
function UserPermissions({ user, isGuest, isBusy, onChange }) {
  return (
    <div>
      {PERMISSIONS.filter((item) => !isGuest || !item.notGuest).map(({ name, title, description }) => (
        <SettingRow key={name} title={title} description={description}>
          <Toggle label={title} checked={user.permissions[name]} disabled={isBusy} onChange={(value) => onChange({ [name]: value })} />
        </SettingRow>
      ))}
    </div>
  );
}

export default UserPermissions;
