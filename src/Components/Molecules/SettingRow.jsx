import Text from '../Atoms/generalText.jsx';
import '../Molecules/SettingRow.css';

// Settings row: name and description on the left, control on the right
function SettingRow({ title, description, children }) {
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
