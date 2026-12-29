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
    let label = 'Earlier';
    if (day >= today) label = 'Today';
    else if (day >= today - DAY_MS) label = 'Yesterday';
    else if (day >= today - 7 * DAY_MS) label = 'This week';
    else if (day >= today - 30 * DAY_MS) label = 'This month';
    groups.set(label, [...(groups.get(label) ?? []), item]);
  });
  return [...groups.entries()].map(([label, groupItems]) => ({ label, items: groupItems }));
};

const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export const relativeTime = (timestamp) => {
  const seconds = Math.round((timestamp - Date.now()) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 60) return 'just now';
  if (abs < 3600) return formatter.format(Math.round(seconds / 60), 'minute');
  if (abs < 86_400) return formatter.format(Math.round(seconds / 3600), 'hour');
  if (abs < 30 * 86_400) return formatter.format(Math.round(seconds / 86_400), 'day');
  return new Date(timestamp).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' });
};
