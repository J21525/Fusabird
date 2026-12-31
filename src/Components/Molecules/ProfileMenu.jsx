import { useEffect, useRef, useState } from 'react';
import ProfileAvatar from '../Atoms/ProfileAvatar.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { useReloadData } from '../../hooks/useReloadData.js';
import { useSettings } from '../../hooks/useSettings.js';
import { useUi } from '../../hooks/useUi.js';
import { bannerCss } from '../../utils/banner.js';
import { profileName } from '../../utils/profileStorage.js';
import { t } from '../../i18n/index.js';
import '../Molecules/ProfileMenu.css';

// Top bar profile button: shows who is signed in and gives access to sign-out
function ProfileMenu() {
  const { activeProfile, isGuest, signOut } = useAuth();
  const { openSettings } = useUi();
  const { settings } = useSettings();
  const { reload } = useReloadData();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handlePointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) setIsOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      setIsOpen(false);
      containerRef.current.querySelector('button').focus();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  if (!activeProfile) return null;

  return (
    <div className="profile-menu" ref={containerRef}>
      <button
        type="button"
        className="profile-menu-button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        aria-label={t('Account: {name}', { name: profileName(activeProfile) })}
      >
        <ProfileAvatar avatarId={activeProfile.avatarId} customImage={activeProfile.customImage} name="" size={34} />
      </button>

      {isOpen && (
        <div className="profile-menu-popover">
          <div
            className="profile-menu-header"
            style={bannerCss(activeProfile.bannerImageId) ? { backgroundImage: bannerCss(activeProfile.bannerImageId) } : undefined}
          >
            <ProfileAvatar avatarId={activeProfile.avatarId} customImage={activeProfile.customImage} name="" size={44} />
            <div className="profile-menu-names">
              <strong>{profileName(activeProfile)}</strong>
              {activeProfile.alias && <span>{activeProfile.alias}</span>}
              {activeProfile.bio && <span>{activeProfile.bio}</span>}
            </div>
          </div>
          <button
            type="button"
            className="profile-menu-item"
            onClick={() => {
              setIsOpen(false);
              openSettings();
            }}
          >
            <Icon name="settings" size={18} />
            {t('Settings')}
          </button>
          {settings.useCache && (
            <button
              type="button"
              className="profile-menu-item"
              onClick={() => {
                setIsOpen(false);
                reload();
              }}
            >
              <Icon name="refresh" size={18} />
              {t('Reload data')}
            </button>
          )}
          <button type="button" className="profile-menu-item" onClick={signOut}>
            <Icon name="logout" size={18} />
            {isGuest ? t('Leave guest mode') : t('Sign out')}
          </button>
        </div>
      )}
    </div>
  );
}

export default ProfileMenu;
