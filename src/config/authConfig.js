// Guest account: the credentials are fixed and can't be edited from the UI.
// They are public by design, since anyone who can open the app can sign in as guest.
export const GUEST_CREDENTIALS = Object.freeze({ username: 'guess', password: 'defaultpass' });

export const GUEST_PROFILE = Object.freeze({
  accountId: 'guess',
  username: GUEST_CREDENTIALS.username,
  displayName: 'Guest',
  avatarId: 'guest',
  customImage: null,
  bio: '',
  color: null,
  bannerImageId: null,
  isGuest: true,
});

// Maximum number of profiles saved on one device (guest excluded)
export const MAX_PROFILES = 5;
export const DEFAULT_AVATAR_ID = 'headphones';
