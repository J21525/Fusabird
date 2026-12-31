import { dbDelete, dbGet, dbSet } from '../services/appDb.js';
import { createGuard } from './loginGuard.js';
import { t } from '../i18n/index.js';

// Quick-access passcode: stores the account password encrypted in the local database, so the user can sign in
// with a shorter secret. Optional.
//
// Security: the password is never stored in plain text. It is encrypted with AES-256-GCM using a key derived from the
// passcode with PBKDF2 (250,000 iterations, own salt). This is weaker than typing the password: anyone who copies the
// device's database can try to guess the passcode, hence the minimum length.
// Requires HTTPS or localhost (browsers don't expose Web Crypto over HTTP).

export const MIN_VAULT_SECRET_LENGTH = 6;
const ITERATIONS = 250_000;
const vaultGuard = createGuard('ytm-vault-guard');

export const isVaultAvailable = () => typeof crypto !== 'undefined' && Boolean(crypto.subtle);

const vaultKey = (accountId) => `vault:${accountId}`;
const encoder = new TextEncoder();

const toBase64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromBase64 = (text) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

const deriveKey = async (secret, salt) => {
  const material = await crypto.subtle.importKey('raw', encoder.encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
};

export const hasVault = (accountId) => dbGet(vaultKey(accountId)) !== null;

const listeners = new Set();
const notify = () => listeners.forEach((listener) => listener());

export const subscribeVault = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const clearVault = (accountId) => {
  dbDelete(vaultKey(accountId));
  notify();
};

export const saveToVault = async (accountId, password, secret) => {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(secret, salt);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(password));
  dbSet(vaultKey(accountId), { salt: toBase64(salt), iv: toBase64(iv), data: toBase64(data) });
  notify();
};

// Returns the password, or throws an error with code 'locked' | 'bad_secret'
export const openVault = async (accountId, secret) => {
  const lockMs = vaultGuard.getLockRemainingMs();
  if (lockMs > 0) {
    throw Object.assign(new Error(t('Too many failed attempts. Wait {count} s.', { count: Math.ceil(lockMs / 1000) })), { code: 'locked' });
  }
  const stored = dbGet(vaultKey(accountId));
  try {
    if (!stored) throw new Error('empty');
    const key = await deriveKey(secret, fromBase64(stored.salt));
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(stored.iv) }, key, fromBase64(stored.data));
    vaultGuard.reset();
    return new TextDecoder().decode(plain);
  } catch {
    vaultGuard.registerFailedAttempt();
    throw Object.assign(new Error(t('Incorrect quick-access passcode.')), { code: 'bad_secret' });
  }
};
