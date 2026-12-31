// Form input validation, before anything is sent to the server

import { t } from '../i18n/index.js';

const MAX_USERNAME_LENGTH = 64;
const MAX_PASSWORD_LENGTH = 256;
const MIN_NEW_PASSWORD_LENGTH = 8;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

export const validateUsername = (value) => {
  const username = value.trim();
  if (!username) return t('Enter your username.');
  if (username.length > MAX_USERNAME_LENGTH) return t("The username can't be longer than {count} characters.", { count: MAX_USERNAME_LENGTH });
  if (CONTROL_CHARACTERS.test(username)) return t('The username contains invalid characters.');
  return '';
};

// The password isn't trimmed: spaces may be part of it
export const validatePassword = (value) => {
  if (!value) return t('Enter your password.');
  if (value.length > MAX_PASSWORD_LENGTH) return t("The password can't be longer than {count} characters.", { count: MAX_PASSWORD_LENGTH });
  return '';
};

// Same limits as the built-in server
export const validateNewPassword = (value) => {
  if ([...value].length < MIN_NEW_PASSWORD_LENGTH) return t('Use at least {count} characters.', { count: MIN_NEW_PASSWORD_LENGTH });
  return validatePassword(value);
};

export const validateAlias = (value) => {
  const name = value.trim();
  if (name.length > 24) return t("The alias can't be longer than 24 characters.");
  if (CONTROL_CHARACTERS.test(name)) return t('The alias contains invalid characters.');
  return '';
};

// An unencrypted connection exposes the password on the network (localhost is considered safe)
export const isConnectionInsecure = () =>
  typeof window !== 'undefined' &&
  !window.isSecureContext &&
  !['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
