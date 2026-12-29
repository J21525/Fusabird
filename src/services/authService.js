import axios from 'axios';
import md5 from 'md5';

const LOGIN_URL = '/navidrome/auth/login';

export class AuthError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AuthError';
    this.code = code; // 'bad_credentials' | 'rate_limited' | 'network' | 'server' | 'invalid_response'
  }
}

// Closes the session on the built-in server. Navidrome has no such endpoint: there the token simply expires.
export const requestLogout = (token) =>
  fetch('/navidrome/auth/logout', {
    method: 'POST',
    headers: { 'X-ND-Authorization': `Bearer ${token}` },
    keepalive: true,
  }).catch(() => {});

const createSalt = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => byte.toString(16).padStart(2, '0')).join('');

// Signs in to Navidrome. The password is sent once (POST with a JSON body, never in the URL) and then discarded;
// only the tokens returned by the server are kept.
export const requestLogin = async (username, password) => {
  try {
    const { data } = await axios.post(LOGIN_URL, { username, password }, { timeout: 15000 });
    if (!data?.token) throw new AuthError('invalid_response', 'Unexpected response from the server.');

    // Navidrome returns the Subsonic salt and token ready to use. Older versions may not, in which case they are
    // derived here with a new salt (the password still isn't stored).
    let subsonicSalt = data.subsonicSalt;
    let subsonicToken = data.subsonicToken;
    if (!subsonicSalt || !subsonicToken) {
      subsonicSalt = createSalt();
      subsonicToken = md5(password + subsonicSalt);
    }

    return {
      username: data.username ?? username,
      userId: data.id ?? null,
      serverName: data.name ?? null,
      // Navidrome administrators have its own screens; ours only work with the built-in server
      isBuiltInServer: data.server === 'mixvault',
      isServerAdmin: data.server === 'mixvault' && data.isAdmin === true,
      token: data.token,
      subsonicSalt,
      subsonicToken,
    };
  } catch (error) {
    if (error instanceof AuthError) throw error;
    const status = error.response?.status;
    // Same message for a wrong username or password, so it doesn't reveal which one failed
    if (status === 401 || status === 403) {
      throw new AuthError('bad_credentials', 'Incorrect username or password.');
    }
    if (status === 429) throw new AuthError('rate_limited', 'Too many attempts. Wait a few minutes.');
    if (!error.response) {
      throw new AuthError('network', "Couldn't connect to the Navidrome server.");
    }
    throw new AuthError('server', `The server responded with an error (${status}).`);
  }
};
