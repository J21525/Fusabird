import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Icon from '../Atoms/generalIcon.jsx';
import { prefersLessMotion } from '../../utils/motion.js';
import { t } from '../../i18n/index.js';

const SHORT = 5;

// Card with the first items of a list, which grows to show the rest
// children(items): the list with the items to show
function ExpandingPanel({ title, items, children }) {
  const [isOpen, setIsOpen] = useState(false);
  const bodyRef = useRef(null);
  const id = useId();
  const rest = items.length - SHORT;

  const toggle = () => {
    const body = bodyRef.current;
    const from = body.getBoundingClientRect().height; // also halfway through another change
    body.getAnimations().forEach((animation) => animation.cancel());
    flushSync(() => setIsOpen((open) => !open));
    if (prefersLessMotion()) return;
    body.animate(
      { height: [`${from}px`, `${body.getBoundingClientRect().height}px`], overflow: ['clip', 'clip'] },
      { duration: 340, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
  };

  return (
    <section className="stats-panel" aria-labelledby={`${id}-title`}>
      <h2 className="title-song" id={`${id}-title`}>
        {title}
      </h2>
      <div ref={bodyRef} id={`${id}-body`}>
        {children(isOpen ? items : items.slice(0, SHORT))}
      </div>
      {rest > 0 && (
        <button type="button" className="stats-panel-more" aria-expanded={isOpen} aria-controls={`${id}-body`} onClick={toggle}>
          {isOpen ? t('Show fewer') : t('Show {count} more', { count: rest })}
          <span className="visually-hidden">: {title}</span>
          <Icon name="chevron-down" size={18} />
        </button>
      )}
    </section>
  );
}

export default ExpandingPanel;
