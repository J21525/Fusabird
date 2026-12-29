import CoverImage from '../Atoms/generalImage.jsx';
import Text from '../Atoms/generalText.jsx';
import '../Molecules/QuickPickItem.css';

// Quick picks row: small cover, title and artist. A click plays it.
function QuickPickItem({ cover, title, subtitle, onPlay }) {
  const handleClick = (event) => {
    if (event.target.closest('a, button')) return;
    onPlay?.();
  };

  return (
    <div className="quick-pick-item" onClick={handleClick}>
      <CoverImage image={cover} alt={title} variant="mini" />
      <div className="quick-pick-info">
        <Text text={title} variant="song" />
        <Text text={subtitle} variant="secondary" />
      </div>
    </div>
  );
}

export default QuickPickItem;
