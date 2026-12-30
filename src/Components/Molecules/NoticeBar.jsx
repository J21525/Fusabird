import { useEffect, useState, useSyncExternalStore } from 'react';
import { dismissNotice, getNotice, subscribeToNotices } from '../../utils/notices.js';
import '../Molecules/NoticeBar.css';

const VISIBLE_MS = 7000;

// Latest message, with its Undo button. It waits while the pointer or the keyboard focus is on it.
function NoticeBar() {
  const notice = useSyncExternalStore(subscribeToNotices, getNotice);
  const [isHeld, setIsHeld] = useState(false);

  useEffect(() => {
    if (!notice || isHeld) return undefined;
    const timer = setTimeout(() => dismissNotice(), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [notice, isHeld]);

  const handleUndo = () => {
    setIsHeld(false); // the button disappears without a blur or leave event
    dismissNotice();
    notice.onUndo();
  };

  return (
    <div className="notice-area" role="status">
      {notice && (
        <div
          key={notice.id}
          className="notice"
          onPointerEnter={() => setIsHeld(true)}
          onPointerLeave={() => setIsHeld(false)}
          onFocus={() => setIsHeld(true)}
          onBlur={() => setIsHeld(false)}
        >
          <span className="notice-text">{notice.text}</span>
          {notice.onUndo && (
            <button type="button" className="notice-undo" onClick={handleUndo}>
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default NoticeBar;
