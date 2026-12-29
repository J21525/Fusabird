import { useEffect, useRef, useState } from 'react';
import IconButton from '../Atoms/generalIconButton.jsx';
import PlaylistPicker from './PlaylistPicker.jsx';
import '../Molecules/AddToPlaylistMenu.css';

// placement: 'down' for list rows, 'up' for the player bar
function AddToPlaylistMenu({ songId, placement = 'down' }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  // Close on outside click or Escape
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleMouseDown = (event) => {
      if (!containerRef.current?.contains(event.target)) setIsOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div className="playlist-menu" ref={containerRef}>
      <IconButton
        icon="playlist-add"
        label="Add to playlist"
        active={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      />
      {isOpen && (
        <div className={`playlist-popover ${placement}`}>
          <PlaylistPicker songId={songId} onClose={() => setIsOpen(false)} />
        </div>
      )}
    </div>
  );
}

export default AddToPlaylistMenu;
