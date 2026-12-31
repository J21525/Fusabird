import Text from '../Atoms/generalText.jsx';
import { useSettingMatch } from '../../hooks/useSettingMatch.js';
import '../Molecules/SettingRow.css';

// Settings row: name and description on the left, control on the right
function SettingRow({ title, description, children }) {
  if (!useSettingMatch(title, description)) return null;
  return (
    <div className="setting-row">
      <div className="setting-row-text">
        <Text text={title} variant="song" />
        {description && <Text text={description} />}
      </div>
      <div className="setting-row-control">{children}</div>
    </div>
  );
}

export default SettingRow;
