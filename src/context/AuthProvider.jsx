import { useState, useSyncExternalStore } from 'react';
import { AuthContext } from './AuthContext.js';
import { GUEST_CREDENTIALS, GUEST_PROFILE, DEFAULT_AVATAR_ID, MAX_PROFILES } from '../config/authConfig.js';
import { AuthError, requestLogin, requestLogout } from '../services/authService.js';
import { endSession, getAuthState, startSession, subscribeAuth } from '../services/authStore.js';
import { queryClient } from '../services/queryClient.js';
import { getLockRemainingMs, registerFailedAttempt, resetLoginGuard } from '../utils/loginGuard.js';
import { getAccountId, removeAccountData } from '../utils/accountStorage.js';
import { readProfiles, saveProfiles } from '../utils/profileStorage.js';
import { clearVault, openVault, saveToVault } from '../utils/vault.js';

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

  const signIn = async ({ username, password, remember = false, displayName, avatarId, customImage, vaultSecret }) => {
    const lockMs = getLockRemainingMs();
    if (lockMs > 0) {
      throw new AuthError('locked', `Too many failed attempts. Wait ${Math.ceil(lockMs / 1000)} s.`);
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
      throw new AuthError('profile_limit', `You can only save ${MAX_PROFILES} profiles on this device.`);
    }

    commitProfiles((current) => {
      const profile = {
        ...existing,
        accountId,
        username: result.username,
        displayName: displayName?.trim() || existing?.displayName || result.username,
        avatarId: avatarId ?? existing?.avatarId ?? DEFAULT_AVATAR_ID,
        customImage: customImage === undefined ? (existing?.customImage ?? null) : customImage,
        lastLoginAt: Date.now(),
      };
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
    if (!profile) throw new AuthError('no_profile', 'This profile no longer exists.');
    const password = await openVault(accountId, secret);
    try {
      await signIn({ username: profile.username, password, remember });
    } catch (error) {
      if (error instanceof AuthError && error.code === 'bad_credentials') {
        clearVault(accountId); // the password changed in Navidrome, so the stored copy is useless
        commitProfiles((current) => [...current]);
        throw new AuthError('stale_vault', 'The saved password is no longer valid. Enter the new one.');
      }
      throw error;
    }
  };

  const removeVault = (accountId) => {
    clearVault(accountId);
    commitProfiles((current) => [...current]); // force the UI to refresh
  };

  // Guest credentials always come from the config, never from the form
  const signInAsGuest = async () => {
    const result = await requestLogin(GUEST_CREDENTIALS.username, GUEST_CREDENTIALS.password).catch((error) => {
      if (error instanceof AuthError && error.code === 'bad_credentials') {
        throw new AuthError('guest_unavailable', "The guest account isn't available on this server.");
      }
      throw error;
    });
    queryClient.clear();
    startSession({ ...result, remember: false, isGuest: true });
  };

  const signOut = () => {
    if (session) requestLogout(session.token);
    queryClient.clear();
    endSession('signed_out');
  };

  const updateProfile = (accountId, changes) =>
    commitProfiles((current) =>
      current.map((profile) => (profile.accountId === accountId ? { ...profile, ...changes } : profile)),
    );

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
      profiles.find((profile) => profile.accountId === accountId) ?? {
        bio: '',
        color: null,
        bannerImageId: null,
        accountId,
        username: session.username,
        displayName: session.username,
        avatarId: DEFAULT_AVATAR_ID,
        customImage: null,
      };
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        isGuest: Boolean(session?.isGuest),
        isServerAdmin: Boolean(session?.isServerAdmin && !session.isGuest),
        profiles,
        activeProfile,
        endReason,
        signIn,
        signInWithVault,
        removeVault,
        signInAsGuest,
        signOut,
        updateProfile,
        forgetProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export default AuthProvider;
