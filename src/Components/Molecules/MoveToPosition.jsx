import { useId, useState } from 'react';
import { MenuAction } from './OptionsMenu.jsx';
import { t } from '../../i18n/index.js';
import '../Molecules/PlaylistPicker.css';

// Option of a song in a playlist: moves it to an exact place. position and the number given to onMove start at 1
function MoveToPosition({ position, count, onMove, onClose }) {
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState(String(position));
  const hintId = useId();
  const wanted = Number(text);
  const isValid = /^\d+$/.test(text.trim()) && wanted >= 1 && wanted <= count;

  const move = (event) => {
    event.preventDefault();
    if (!isValid) return;
    onClose();
    if (wanted !== position) onMove(wanted);
  };

  return (
    <>
      <MenuAction icon="grip" label={t('Move to position')} expanded={isOpen} onClick={() => setIsOpen((open) => !open)} />
      <div className={`menu-more${isOpen ? ' is-open' : ''}`} inert={!isOpen}>
        <div>
          <form className="move-to" onSubmit={move} noValidate>
            <p id={hintId} className="playlist-picker-message">
              {t('It is number {position}. Write one from 1 to {count}.', { position, count })}
            </p>
            <div className="playlist-picker-form">
              <input
                type="text"
                inputMode="numeric"
                aria-label={t('New position')}
                aria-describedby={hintId}
                aria-invalid={!isValid}
                maxLength={6}
                value={text}
                onFocus={(event) => event.target.select()}
                onChange={(event) => setText(event.target.value)}
              />
              <button type="submit" disabled={!isValid}>{t('Move')}</button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}

export default MoveToPosition;
