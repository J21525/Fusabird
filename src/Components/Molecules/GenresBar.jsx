import Button from '../Atoms/generalbutton.jsx';
import { t } from '../../i18n/index.js';
import '../Molecules/GenresBar.css';

// chips: [{ id, label }]. Pressing the active chip clears the selection (onSelect receives null).
// wraps: with few chips, those that don't fit go to another line
function GenresBar({ chips = [], activeId = null, onSelect, ariaLabel = t('Filters'), wraps = false }) {
  if (chips.length === 0) return null;

  return (
    <nav className={wraps ? 'bar is-wrapping' : 'bar'} aria-label={ariaLabel}>
      {chips.map((chip) => (
        <Button
          key={chip.id}
          text={chip.label}
          variant="bar"
          active={activeId === chip.id}
          onClick={() => onSelect?.(activeId === chip.id ? null : chip.id)}
        />
      ))}
    </nav>
  );
}

export default GenresBar;
