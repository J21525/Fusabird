import ProfileAvatar from '../Atoms/ProfileAvatar.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import { profileDetail, profileName } from '../../utils/profileStorage.js';
import { t } from '../../i18n/index.js';
import '../Molecules/ProfileCard.css';

// Profile card: large picture with the name underneath.
// isAdd draws the "+" tile used to sign in with another account.
function ProfileCard({ profile, label, isAdd = false, isEditing = false, isSelected = false, onSelect }) {
  const name = isAdd ? label : profileName(profile);

  return (
    <li className="profile-card-item">
      <button
        type="button"
        className={`profile-card${isSelected ? ' is-selected' : ''}`}
        onClick={onSelect}
        aria-label={isEditing && !isAdd ? t('Manage {name}', { name }) : name}
      >
        <span className="profile-card-image">
          {isAdd ? (
            <span className="profile-card-add">
              <Icon name="plus" size={44} />
            </span>
          ) : (
            <ProfileAvatar avatarId={profile.avatarId} customImage={profile.customImage} name="" size={120} />
          )}
          {isEditing && !isAdd && (
            <span className="profile-card-edit" aria-hidden="true">
              <Icon name="edit" size={32} />
            </span>
          )}
        </span>
        <span className="profile-card-name">{name}</span>
        {!isAdd && (profile.isGuest || profileDetail(profile)) && (
          <span className="profile-card-note">{profile.isGuest ? t('No account needed') : profileDetail(profile)}</span>
        )}
      </button>
    </li>
  );
}

export default ProfileCard;
