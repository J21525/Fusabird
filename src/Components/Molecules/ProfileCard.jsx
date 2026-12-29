import ProfileAvatar from '../Atoms/ProfileAvatar.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import '../Molecules/ProfileCard.css';

// Profile card: large picture with the name underneath.
// isAdd draws the "+" tile used to add an account.
function ProfileCard({ profile, label, isAdd = false, isEditing = false, isSelected = false, onSelect }) {
  const name = isAdd ? label : profile.displayName;

  return (
    <li className="profile-card-item">
      <button
        type="button"
        className={`profile-card${isSelected ? ' is-selected' : ''}`}
        onClick={onSelect}
        aria-label={isEditing && !isAdd ? `Edit profile ${name}` : name}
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
        {!isAdd && profile.isGuest && <span className="profile-card-note">No account needed</span>}
      </button>
    </li>
  );
}

export default ProfileCard;
