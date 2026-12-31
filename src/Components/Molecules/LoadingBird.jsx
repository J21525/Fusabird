import { useEffect, useState } from 'react';
import Hummingbird from '../Atoms/Hummingbird.jsx';
import Button from '../Atoms/generalbutton.jsx';
import { t } from '../../i18n/index.js';
import './LoadingBird.css';

const SLOW_MS = 3500; // before the server is given up on (see PULL_TIMEOUT_MS in accountSync.js)

// Loading screen for the waits that block everything. It appears after 0.3 s (see the CSS), so short waits don't flash.
// canReload: offers to reload the page when the server takes too long
function LoadingBird({ message, canReload = false }) {
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="loading-bird" role="status" aria-live="polite">
      <Hummingbird size={148} />
      <p className="loading-bird-title">{message}</p>
      {isSlow && <p className="loading-bird-note">{t('Your server is taking longer than usual to answer.')}</p>}
      {isSlow && canReload && <Button text={t('Reload the page')} icon="refresh" onClick={() => window.location.reload()} />}
    </div>
  );
}

export default LoadingBird;
