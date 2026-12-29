import { NavLink } from 'react-router-dom';
import Text from '../Atoms/generalText.jsx';
import '../Molecules/PlaylistItem.css';

function PlaylistItem({ title, subtitle, to, onNavigate }) {
  return (
    <li>
      <NavLink
        to={to}
        onClick={onNavigate}
        className={({ isActive }) => `playlist-item${isActive ? ' active' : ''}`}
      >
        <Text text={title} variant="menu" />
        <Text text={subtitle} variant="secondary" />
      </NavLink>
    </li>
  );
}

export default PlaylistItem;
