// Converts an ISO date string to a sortable number; invalid dates return 0.
export const toTimestamp = (value) => {
  if (typeof value !== 'string') return 0;
  const time = Date.parse(value);
  return Number.isNaN(time) ? 0 : time;
};
