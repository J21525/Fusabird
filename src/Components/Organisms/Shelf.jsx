import { useRef } from 'react';
import Text from '../Atoms/generalText.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import { t } from '../../i18n/index.js';
import '../Organisms/MusicCarousel.css';

// Horizontal shelf with a title, scroll buttons and a slot for extra actions.
// Shared by card carousels, quick picks, artists and mixes.
function Shelf({ title, subtitle, actions, trackClassName = 'carousel-track', children }) {
  const trackRef = useRef(null);

  const scroll = (direction) => {
    trackRef.current?.scrollBy({ left: direction * 450, behavior: 'smooth' });
  };

  return (
    <section className="carousel-section">
      <div className="carousel-header">
        <div className="carousel-titles">
          <Text text={title} variant="section" />
          {subtitle && <Text text={subtitle} />}
        </div>
        <div className="carousel-controls">
          {actions}
          <button type="button" className="btn-carousel" onClick={() => scroll(-1)} aria-label={t('Previous')}>
            <Icon name="chevron-left" size={20} />
          </button>
          <button type="button" className="btn-carousel" onClick={() => scroll(1)} aria-label={t('Next')}>
            <Icon name="chevron-right" size={20} />
          </button>
        </div>
      </div>

      <div className={trackClassName} ref={trackRef}>
        {children}
      </div>
    </section>
  );
}

export default Shelf;
