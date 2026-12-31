import { formatDate, localized, t } from '../i18n/index.js';

// Selectable Wrapped periods. Each one resolves to { from, to, label } in milliseconds.
const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
const endOfDay = (date) => startOfDay(date) + 24 * 60 * 60 * 1000 - 1;

const formatDay = (timestamp) =>
  formatDate(timestamp, { day: 'numeric', month: 'short', year: 'numeric' });

export const PERIOD_OPTIONS = localized(() => [
  { value: 'all', label: t('All time') },
  { value: 'month', label: t('Last month') },
  { value: 'quarter', label: t('Last 3 months') },
  { value: 'year', label: t('This year') },
  { value: 'lastYear', label: t('Last year') },
  { value: 'custom', label: t('Custom') },
]);

export const buildPeriod = (value, customFrom, customTo) => {
  const now = new Date();
  let from;
  let to = endOfDay(now);
  let label;

  switch (value) {
    case 'all':
      from = 0;
      label = t('all time');
      break;
    case 'month':
      from = startOfDay(new Date(now.getFullYear(), now.getMonth() - 1, now.getDate()));
      label = t('last month');
      break;
    case 'quarter':
      from = startOfDay(new Date(now.getFullYear(), now.getMonth() - 3, now.getDate()));
      label = t('last 3 months');
      break;
    case 'lastYear':
      from = new Date(now.getFullYear() - 1, 0, 1).getTime();
      to = endOfDay(new Date(now.getFullYear() - 1, 11, 31));
      label = String(now.getFullYear() - 1);
      break;
    case 'custom': {
      if (!customFrom || !customTo) return null;
      from = startOfDay(new Date(`${customFrom}T00:00:00`));
      to = endOfDay(new Date(`${customTo}T00:00:00`));
      if (Number.isNaN(from) || Number.isNaN(to) || from > to) return null;
      label = `${formatDay(from)} – ${formatDay(to)}`;
      break;
    }
    default:
      from = new Date(now.getFullYear(), 0, 1).getTime();
      label = String(now.getFullYear());
  }

  return { from, to, label, isAll: value === 'all' };
};
