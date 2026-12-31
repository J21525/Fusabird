import axios from 'axios';
import { t } from '../i18n/index.js';

const LOGIN_URL = '/auth/login';

export class AuthError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AuthError';
    this.code = code; // 'bad_credentials' | 'rate_limited' | 'network' | 'server' | 'invalid_response'
  }
}

// Closes the session on the server
export const requestLogout = (token) =>
  fetch('/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, keepalive: true }).catch(() => {});

// Signs in. The password is sent once (POST with a JSON body, never in the URL) and then discarded;
// only the tokens returned by the server are kept.
export const requestLogin = async (username, password) => {
  try {
    const { data } = await axios.post(LOGIN_URL, { username, password }, { timeout: 15000 });
    if (!data?.token) throw new AuthError('invalid_response', t('Unexpected response from the server.'));

    return {
      username: data.username,
      userId: data.id,
      isAdmin: data.isAdmin === true,
      token: data.token,
      subsonicSalt: data.subsonicSalt,
      subsonicToken: data.subsonicToken,
    };
  } catch (error) {
    if (error instanceof AuthError) throw error;
    const status = error.response?.status;
    // Same message for a wrong username or password, so it doesn't reveal which one failed
    if (status === 401 || status === 403) {
      throw new AuthError('bad_credentials', t('Incorrect username or password.'));
    }
    if (status === 429) throw new AuthError('rate_limited', t('Too many attempts. Wait a few minutes.'));
    if (!error.response) {
      throw new AuthError('network', t("Couldn't connect to the server."));
    }
    throw new AuthError('server', t('The server responded with an error ({status}).', { status: String(status) }));
  }
};
