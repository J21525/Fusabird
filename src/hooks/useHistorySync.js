import { useEffect } from 'react';
import { loadActivity } from '../services/activityService.js';
import { syncHistory } from '../services/historySync.js';
import { queryClient } from '../services/queryClient.js';
import { loadUserStats, loadWrappedPlays } from '../services/statsService.js';
import { getFunctionId } from '../utils/functionId.js';

const MIN_INTERVAL_MS = 60_000;

// Brings the plays from other devices when the user returns to the app
export const useHistorySync = () => {
  useEffect(() => {
    let last = Date.now();
    const handleVisibility = async () => {
      if (document.hidden || Date.now() - last < MIN_INTERVAL_MS) return;
      last = Date.now();
      if (!(await syncHistory())) return;
      [loadActivity, loadUserStats, loadWrappedPlays].forEach((load) =>
        queryClient.invalidateQueries({ queryKey: [getFunctionId(load)] }),
      );
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);
};
