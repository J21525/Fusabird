import { useState, useSyncExternalStore } from 'react';
import { AuthContext } from './AuthContext.js';
import { GUEST_CREDENTIALS, GUEST_PROFILE, DEFAULT_AVATAR_ID, MAX_PROFILES } from '../config/authConfig.js';
import { AuthError, requestLogin, requestLogout } from '../services/authService.js';
import { pushAccount } from '../services/accountSync.js';
import { endSession, getAuthState, startSession, subscribeAuth, updateSession } from '../services/authStore.js';
import { queryClient } from '../services/queryClient.js';
import { followLanguage } from '../utils/language.js';
import { getLockRemainingMs, registerFailedAttempt, resetLoginGuard } from '../utils/loginGuard.js';
import { getAccountId, removeAccountData } from '../utils/accountStorage.js';
import { readProfiles, saveProfiles } from '../utils/profileStorage.js';
import { markUnsaved } from '../utils/unsavedChanges.js';
import { clearVault, openVault, saveToVault } from '../utils/vault.js';
import { t } from '../i18n/index.js';

const SIGN_OUT_WAIT_MS = 3000;

const emptyProfile = (username) => ({
  accountId: getAccountId(username),
  username,
  alias: '',
  avatarId: DEFAULT_AVATAR_ID,
  customImage: null,
  bio: '',
  color: null,
  bannerImageId: null,
});

// Owns the session: sign-in and sign-out, profiles saved on the device, and guest access.
function AuthProvider({ children }) {
  const { session, endReason } = useSyncExternalStore(subscribeAuth, getAuthState);
  const [profiles, setProfiles] = useState(readProfiles);

  const commitProfiles = (updater) =>
    setProfiles((current) => {
      const next = updater(current);
      saveProfiles(next);
      return next;
    });

  const signIn = async ({ username, password, remember = false, vaultSecret }) => {
    const lockMs = getLockRemainingMs();
    if (lockMs > 0) {
      throw new AuthError('locked', t('Too many failed attempts. Wait {count} s.', { count: Math.ceil(lockMs / 1000) }));
    }

    let result;
    try {
      result = await requestLogin(username, password);
    } catch (error) {
      if (error instanceof AuthError && error.code === 'bad_credentials') registerFailedAttempt();
      throw error;
    }

    resetLoginGuard();
    const accountId = getAccountId(result.username);
    const existing = profiles.find((profile) => profile.accountId === accountId);
    if (!existing && profiles.length >= MAX_PROFILES) {
      throw new AuthError('profile_limit', t('You can only save {count} profiles on this device.', { count: MAX_PROFILES }));
    }

    commitProfiles((current) => {
      const profile = { ...(existing ?? emptyProfile(result.username)), username: result.username, lastLoginAt: Date.now() };
      return existing
        ? current.map((item) => (item.accountId === accountId ? profile : item))
        : [...current, profile];
    });

    // Optional quick-access passcode: the password is stored encrypted in the local database
    if (vaultSecret) await saveToVault(accountId, password, vaultSecret);

    queryClient.clear(); // nothing from the previous account may stay in memory
    startSession({ ...result, remember, isGuest: false });
  };

  // Quick-access sign-in: decrypt the saved password, then sign in as usual
  const signInWithVault = async ({ accountId, secret, remember = false }) => {
    const profile = profiles.find((item) => item.accountId === accountId);
    if (!profile) throw new AuthError('no_profile', t('This profile no longer exists.'));
    const password = await openVault(accountId, secret);
    try {
      await signIn({ username: profile.username, password, remember });
    } catch (error) {
      if (error instanceof AuthError && error.code === 'bad_credentials') {
        clearVault(accountId); // the password changed, so the stored copy is useless
        throw new AuthError('stale_vault', t('The saved password is no longer valid. Enter the new one.'));
      }
      throw error;
    }
  };

  // Guest credentials always come from the config, never from the form
  const signInAsGuest = async () => {
    const result = await requestLogin(GUEST_CREDENTIALS.username, GUEST_CREDENTIALS.password).catch((error) => {
      if (error instanceof AuthError && error.code === 'bad_credentials') {
        throw new AuthError('guest_unavailable', t("The guest account isn't available on this server."));
      }
      throw error;
    });
    queryClient.clear();
    startSession({ ...result, remember: false, isGuest: true });
  };

  const signOut = async () => {
    await Promise.race([pushAccount(), new Promise((resolve) => setTimeout(resolve, SIGN_OUT_WAIT_MS))]);
    if (session) requestLogout(session.token);
    queryClient.clear();
    endSession('signed_out');
    followLanguage();
  };

  const patchProfile = (accountId, changes) =>
    commitProfiles((current) =>
      current.map((profile) => (profile.accountId === accountId ? { ...profile, ...changes } : profile)),
    );

  // Profile of the signed-in user. It is sent to the server shortly after.
  const updateProfile = (changes) => {
    patchProfile(getAccountId(session.username), changes);
    markUnsaved(['profile']);
  };

  // What the server says about the account when the app opens
  const applyServerAccount = ({ isAdmin, profile }) => {
    updateSession({ isAdmin });
    if (profile) patchProfile(getAccountId(session.username), profile);
  };

  // Forgetting a profile also deletes its local settings
  const forgetProfile = (accountId) => {
    removeAccountData(accountId);
    commitProfiles((current) => current.filter((profile) => profile.accountId !== accountId));
  };

  let activeProfile = null;
  if (session?.isGuest) activeProfile = GUEST_PROFILE;
  else if (session) {
    const accountId = getAccountId(session.username);
    activeProfile =
      profiles.find((profile) => profile.accountId === accountId) ?? emptyProfile(session.username);
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        isGuest: Boolean(session?.isGuest),
        isServerAdmin: Boolean(session?.isAdmin && !session.isGuest),
        profiles,
        activeProfile,
        endReason,
        signIn,
        signInWithVault,
        removeVault: clearVault,
        signInAsGuest,
        signOut,
        updateProfile,
        applyServerAccount,
        forgetProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export default AuthProvider;
