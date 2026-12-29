import Button from '../Atoms/generalbutton.jsx';
import '../Molecules/GenresBar.css';

// chips: [{ id, label }]. Pressing the active chip clears the selection (onSelect receives null).
function GenresBar({ chips = [], activeId = null, onSelect, ariaLabel = 'Filters' }) {
  if (chips.length === 0) return null;

  return (
    <nav className="bar" aria-label={ariaLabel}>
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
