import { useRef } from 'react';
import TabPanel from './TabPanel.jsx';
import { useSlidingPill } from '../../hooks/useSlidingPill.js';
import '../Atoms/generalSelect.css';
import '../Molecules/SectionLayout.css';

// Sections in groups: a menu on the left, or a single selector when there is little width.
// groups: [{ title, items: [{ value, label }] }]
function SectionLayout({ label, groups, value, onChange, children }) {
  const menuRef = useRef(null);
  const markPosition = useSlidingPill(menuRef, '.section-menu-pill', value);
  const options = groups.flatMap((group) => group.items);

  const choose = (nextValue) => {
    markPosition();
    onChange(nextValue);
  };

  return (
    <div className="section-layout">
      <div className="section-layout-body">
        <nav className="section-menu" aria-label={label} ref={menuRef}>
          {groups.map((group) => (
            <div key={group.title}>
              <h2 className="section-menu-title">{group.title}</h2>
              <ul>
                {group.items.map((item) => (
                  <li key={item.value}>
                    <button
                      type="button"
                      className="section-menu-item"
                      aria-current={item.value === value ? 'true' : undefined}
                      onClick={() => choose(item.value)}
                    >
                      {item.value === value && <span className="section-menu-pill" aria-hidden="true" />}
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <select className="select section-select" aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
          {groups.map((group) => (
            <optgroup key={group.title} label={group.title}>
              {group.items.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>

        <TabPanel className="section-content" value={value} options={options}>
          {children}
        </TabPanel>
      </div>
    </div>
  );
}

export default SectionLayout;
