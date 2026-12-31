import { language, loadLanguage, resolveLanguage } from '../i18n/index.js';
import { dbFlush, dbGet } from '../services/appDb.js';
import { getSession } from '../services/authStore.js';
import { SETTINGS_KEY, getAccountKey } from './accountStorage.js';

const RELOAD_KEY = 'language-reload'; // language of the last reload, so a language that can't be loaded doesn't repeat it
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

export const startLanguage = async () => {
  await loadLanguage(await getChosenLanguage());
};

// Reloads the page when the account, or the sign-in screen, uses another language. Resolves to whether it does.
export const followLanguage = async () => {
  const wanted = resolveLanguage(await getChosenLanguage());
  try {
    if (wanted === language) {
      sessionStorage.removeItem(RELOAD_KEY);
      return false;
    }
    if (sessionStorage.getItem(RELOAD_KEY) === wanted) return false;
    sessionStorage.setItem(RELOAD_KEY, wanted);
  } catch {
    return false; // without storage, the session would be lost
  }
  await dbFlush();
  window.location.reload();
  return true;
};
