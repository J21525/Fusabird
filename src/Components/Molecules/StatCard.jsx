import { useEffect, useRef, useState } from 'react';
import { prefersLessMotion } from '../../utils/motion.js';
import { locale } from '../../i18n/index.js';
import '../Molecules/StatCard.css';

const COUNT_MS = 700;

// Whole numbers only ("1,234"): years, sizes and versions are shown as they are
const toCount = (value) => (/^\d{1,3}(,\d{3})*$|^\d+$/.test(String(value)) ? Number(String(value).replaceAll(',', '')) : null);

// Number that counts from the last one shown (0 at first) to the new one
function Counter({ target, text }) {
  const [shown, setShown] = useState(() => (prefersLessMotion() ? target : 0));
  const shownRef = useRef(shown);

  useEffect(() => {
    const from = shownRef.current;
    if (from === target) return undefined;
    const length = prefersLessMotion() ? 1 : COUNT_MS;
    const start = performance.now();
    let frame;
    const step = (now) => {
      const progress = Math.min(1, Math.max(0, now - start) / length);
      shownRef.current = Math.round(from + (target - from) * (1 - (1 - progress) ** 3));
      setShown(shownRef.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return (
    <>
      <span aria-hidden="true">{shown === target ? text : shown.toLocaleString(locale)}</span>
      <span className="visually-hidden">{text}</span>
    </>
  );
}

// Large figure with its label (songs, minutes, artists...)
function StatCard({ label, value, hint }) {
  const count = toCount(value);
  return (
    <div className="stat-card">
      <span className="stat-card-value">{count === null ? value : <Counter target={count} text={String(value)} />}</span>
      <span className="stat-card-label">{label}</span>
      {hint && <span className="stat-card-hint">{hint}</span>}
    </div>
  );
}

export default StatCard;
