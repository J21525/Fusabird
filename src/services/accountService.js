import { nativeClient } from './navidromeNativeClient.js';

const MESSAGES = {
  wrong_password: 'The current password is incorrect.',
  invalid_password: 'The new password needs between 8 and 256 characters.',
  guest_account: 'Only an administrator can change the password of the guest account.',
  rate_limited: 'Too many attempts. Wait 30 seconds and try again.',
};

// Built-in server only. Closes the account's other sessions; this one stays open.
export const changePassword = async (currentPassword, newPassword) => {
  try {
    await nativeClient.post('/api/password', { currentPassword, newPassword });
  } catch (error) {
    const known = MESSAGES[error.response?.data?.error];
    throw new Error(known ?? (error.response ? 'The server had a problem. Try again.' : "Couldn't connect to the server."), { cause: error });
  }
};
