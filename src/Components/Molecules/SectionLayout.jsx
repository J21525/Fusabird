import { useRef } from 'react';
import SectionFrame from './SectionFrame.jsx';
import TabPanel from './TabPanel.jsx';
import { useSlidingPill } from '../../hooks/useSlidingPill.js';
import '../Atoms/generalSelect.css';
import '../Molecules/SectionLayout.css';

// Sections in groups: a menu where the user wants it, or a single selector when there is little width.
// page: one of SECTION_PAGES
// groups: [{ title, items: [{ value, label }] }]
function SectionLayout({ page, label, groups, value, onChange, children }) {
  const menuRef = useRef(null);
  const markPosition = useSlidingPill(menuRef, '.section-menu-pill', value);
  const options = groups.flatMap((group) => group.items);

  const choose = (nextValue) => {
    markPosition();
    onChange(nextValue);
  };

  const menu = (
    <>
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
    </>
  );

  return (
    <SectionFrame page={page} menu={menu}>
      <TabPanel value={value} options={options}>
        {children}
      </TabPanel>
    </SectionFrame>
  );
}

export default SectionLayout;
