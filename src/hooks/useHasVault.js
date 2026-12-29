import { useSyncExternalStore } from 'react';
import { hasVault, subscribeVault } from '../utils/vault.js';

// Whether the account has a quick-access passcode on this device. Components must use this instead of calling
// hasVault() while rendering: the React compiler would cache the first answer.
export const useHasVault = (accountId) =>
  useSyncExternalStore(subscribeVault, () => Boolean(accountId) && hasVault(accountId));
