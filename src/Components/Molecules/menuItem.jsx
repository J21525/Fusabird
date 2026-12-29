import { NavLink } from 'react-router-dom';
import Icon from '../Atoms/generalIcon.jsx';
import Text from '../Atoms/generalText.jsx';
import '../Molecules/menuItem.css';

// icon: icon name from generalIcon.jsx
function MenuItem({ icon, label, to, onNavigate }) {
  return (
    <li>
      <NavLink
        to={to}
        end={to === '/'}
        onClick={onNavigate}
        className={({ isActive }) => `menu-item${isActive ? ' active' : ''}`}
      >
        <Icon name={icon} />
        <Text text={label} variant="menu" />
      </NavLink>
    </li>
  );
}

export default MenuItem;
