import { useContext } from 'react';
import Text from '../Atoms/generalText.jsx';
import { SettingSearchContext } from '../../context/SettingSearchContext.js';
import { useSettingMatch } from '../../hooks/useSettingMatch.js';

// Options under a heading. In a search it only shows the ones that match, and hides itself without them (SettingsDialog.css)
function SettingGroup({ title, children }) {
  const search = useContext(SettingSearchContext);
  const group = (
    <div className="setting-group">
      <Text text={title} variant="song" />
      {children}
    </div>
  );
  if (!search) return group;
  return (
    <SettingSearchContext.Provider value={{ query: search.query, path: `${search.path} ${title}` }}>
      {group}
    </SettingSearchContext.Provider>
  );
}

// Something that isn't a <SettingRow />. words: what it can be found by
export function SettingBlock({ words, children }) {
  return useSettingMatch(words) && <div className="setting-block">{children}</div>;
}

export default SettingGroup;
