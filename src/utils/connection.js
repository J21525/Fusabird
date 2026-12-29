// Whether the browser reports data saver or a really poor connection (2G).
// "downlink" and the 3G type are deliberately ignored: browsers derive them from recent traffic, so they read low on
// local networks or when idle, even on a good connection. Genuinely slow links are covered elsewhere: a video that
// stalls repeatedly pauses itself.
export const isSlowConnection = () => {
  if (typeof navigator === 'undefined' || !navigator.connection) return false;
  const { saveData, effectiveType } = navigator.connection;
  return saveData === true || effectiveType === 'slow-2g' || effectiveType === '2g';
};
