import { apiClient } from './apiClient.js';
import { localized, t } from '../i18n/index.js';

const MESSAGES = localized(() => ({
  wrong_password: t('The current password is incorrect.'),
  invalid_password: t('The new password needs between 8 and 256 characters.'),
  guest_account: t('Only an administrator can change the password of the guest account.'),
  rate_limited: t('Too many attempts. Wait 30 seconds and try again.'),
}));

// Closes the account's other sessions; this one stays open.
export const changePassword = async (currentPassword, newPassword) => {
  try {
    await apiClient.post('/password', { currentPassword, newPassword });
  } catch (error) {
    const known = MESSAGES[error.response?.data?.error];
    throw new Error(known ?? (error.response ? t('The server had a problem. Try again.') : t("Couldn't connect to the server.")), { cause: error });
  }
};
