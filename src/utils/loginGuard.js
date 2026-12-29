// Failed attempt throttling on this device. A courtesy barrier that doesn't replace the server's own protection:
// after 5 consecutive failures it locks for increasing periods.
// Used for the Navidrome password and, separately, for the quick-access passcode.

const FREE_ATTEMPTS = 5;
const BASE_LOCK_MS = 30_000;
const MAX_LOCK_MS = 15 * 60_000;

export const createGuard = (storageKey) => {
  const read = () => {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
      return {
        failures: Number.isFinite(stored.failures) ? stored.failures : 0,
        lockedUntil: Number.isFinite(stored.lockedUntil) ? stored.lockedUntil : 0,
      };
    } catch {
      return { failures: 0, lockedUntil: 0 };
    }
  };
  const write = (value) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(value));
    } catch {
      // No storage: the throttle only lasts until the page reloads
    }
  };

  return {
    getLockRemainingMs: () => Math.max(0, read().lockedUntil - Date.now()),
    registerFailedAttempt: () => {
      const nextFailures = read().failures + 1;
      const extra = nextFailures - FREE_ATTEMPTS;
      const lockMs = extra >= 0 ? Math.min(BASE_LOCK_MS * 2 ** extra, MAX_LOCK_MS) : 0;
      write({ failures: nextFailures, lockedUntil: lockMs ? Date.now() + lockMs : 0 });
      return lockMs;
    },
    reset: () => write({ failures: 0, lockedUntil: 0 }),
  };
};

const loginGuard = createGuard('ytm-login-guard');
export const getLockRemainingMs = loginGuard.getLockRemainingMs;
export const registerFailedAttempt = loginGuard.registerFailedAttempt;
export const resetLoginGuard = loginGuard.reset;
