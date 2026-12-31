import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { dismissNotice, getNotice, subscribeToNotices } from '../../utils/notices.js';
import { t } from '../../i18n/index.js';
import '../Molecules/NoticeBar.css';

const VISIBLE_MS = 4000; // the ring of the Undo button takes the same time (see NoticeBar.css)

// One message. It waits while the pointer or the keyboard focus is on it.
function Notice({ notice }) {
  const [isHeld, setIsHeld] = useState(false);
  const leftRef = useRef(VISIBLE_MS);

  useEffect(() => {
    if (isHeld) return undefined;
    const start = Date.now();
    const timer = setTimeout(() => dismissNotice(), leftRef.current);
    return () => {
      clearTimeout(timer);
      leftRef.current = Math.max(600, leftRef.current - (Date.now() - start));
    };
  }, [isHeld]);

  const handleUndo = () => {
    dismissNotice();
    notice.onUndo();
  };

  return (
    <div
      className={`notice${notice.isLeaving ? ' is-leaving' : ''}${isHeld ? ' is-held' : ''}`}
      onPointerEnter={(event) => event.pointerType === 'mouse' && setIsHeld(true)}
      onPointerLeave={() => setIsHeld(false)}
      onFocus={() => setIsHeld(true)}
      onBlur={() => setIsHeld(false)}
    >
      <span className="notice-text">{notice.text}</span>
      {notice.onUndo && (
        <button type="button" className="notice-undo" disabled={notice.isLeaving} onClick={handleUndo}>
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="10" cy="10" r="8" opacity="0.3" />
            <circle className="notice-ring" cx="10" cy="10" r="8" transform="rotate(-90 10 10)" />
          </svg>
          {t('Undo')}
        </button>
      )}
    </div>
  );
}

function NoticeBar() {
  const notice = useSyncExternalStore(subscribeToNotices, getNotice);
  return (
    <div className="notice-area" role="status">
      {notice && <Notice key={notice.id} notice={notice} />}
    </div>
  );
}

export default NoticeBar;
