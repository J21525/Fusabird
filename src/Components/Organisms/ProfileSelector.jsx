import Button from '../Atoms/generalbutton.jsx';
import ProfileCard from '../Molecules/ProfileCard.jsx';
import { GUEST_PROFILE, MAX_PROFILES } from '../../config/authConfig.js';
import { t } from '../../i18n/index.js';
import '../Organisms/ProfileSelector.css';

// Profile picker: profiles saved on this device, plus guest and another account
function ProfileSelector({ profiles, isEditing, onToggleEditing, onSelectProfile, onAddAccount, onSelectGuest }) {
  const canAdd = profiles.length < MAX_PROFILES;

  return (
    <section className="profile-selector" aria-labelledby="profile-selector-title">
      <h1 id="profile-selector-title" className="profile-selector-title">
        {isEditing ? t('Manage profiles') : t("Who's listening?")}
      </h1>

      <ul className="profile-selector-grid">
        {profiles.map((profile) => (
          <ProfileCard
            key={profile.accountId}
            profile={profile}
            isEditing={isEditing}
            onSelect={() => onSelectProfile(profile)}
          />
        ))}
        {!isEditing && <ProfileCard profile={GUEST_PROFILE} onSelect={onSelectGuest} />}
        {!isEditing && canAdd && <ProfileCard isAdd label={t('Use another account')} onSelect={onAddAccount} />}
      </ul>

      {profiles.length > 0 && (
        <Button
          text={isEditing ? t('Done') : t('Manage profiles')}
          variant={isEditing ? 'primary' : 'secondary'}
          icon={isEditing ? 'check' : 'edit'}
          onClick={onToggleEditing}
        />
      )}
    </section>
  );
}

export default ProfileSelector;
