import { formatDate, locale, t } from '../i18n/index.js';

const DAY_MS = 86_400_000;

const startOfDay = (timestamp) => {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
};

// Groups dated items under "Today", "Yesterday", "This week", "This month" and "Earlier"
export const groupByDay = (items, getTimestamp) => {
  const today = startOfDay(Date.now());
  const groups = new Map();
  items.forEach((item) => {
    const day = startOfDay(getTimestamp(item));
    let label = t('Earlier');
    if (day >= today) label = t('Today');
    else if (day >= today - DAY_MS) label = t('Yesterday');
    else if (day >= today - 7 * DAY_MS) label = t('This week');
    else if (day >= today - 30 * DAY_MS) label = t('This month');
    groups.set(label, [...(groups.get(label) ?? []), item]);
  });
  return [...groups.entries()].map(([label, groupItems]) => ({ label, items: groupItems }));
};

export const relativeTime = (timestamp) => {
  const seconds = Math.round((timestamp - Date.now()) / 1000);
  const abs = Math.abs(seconds);
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (abs < 60) return t('just now');
  if (abs < 3600) return formatter.format(Math.round(seconds / 60), 'minute');
  if (abs < 86_400) return formatter.format(Math.round(seconds / 3600), 'hour');
  if (abs < 30 * 86_400) return formatter.format(Math.round(seconds / 86_400), 'day');
  return formatDate(timestamp, { day: 'numeric', month: 'short', year: 'numeric' });
};
