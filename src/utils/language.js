import { loadLanguage } from '../i18n/index.js';
import { dbGet } from '../services/appDb.js';
import { getSession } from '../services/authStore.js';
import { SETTINGS_KEY, getAccountKey } from './accountStorage.js';

const WAIT_MS = 1500;

// The administrator chooses it. null: the one of the browser
const getSignInLanguage = async () => {
  try {
    const response = await fetch('/auth/options', { signal: AbortSignal.timeout(WAIT_MS) });
    return (await response.json()).language ?? null;
  } catch {
    return null;
  }
};

const getChosenLanguage = () => (getSession() ? dbGet(getAccountKey(SETTINGS_KEY))?.language : getSignInLanguage());

let lastCall = 0;

// Uses the language of the account, or the one of the sign-in screen without a session. The first time it goes before the
// app, and later whenever that may have changed.
export const followLanguage = async () => {
  const call = ++lastCall;
  const chosen = await getChosenLanguage();
  if (call === lastCall) await loadLanguage(chosen);
};
