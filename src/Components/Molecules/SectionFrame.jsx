import { useSectionPlace } from '../../hooks/useSectionPlace.js';
import '../Molecules/SectionFrame.css';

// Puts the menu of a page where the user wants it: above, below or beside the content.
// page: one of SECTION_PAGES. menu: a <SegmentedControl />, a <GenresBar /> or the one of <SectionLayout />
function SectionFrame({ page, menu, children }) {
  const place = useSectionPlace(page);
  return (
    <div className={`section-frame at-${place}`}>
      <div className="section-frame-body">
        <div className="section-frame-menu">{menu}</div>
        <div className="section-frame-content">{children}</div>
      </div>
    </div>
  );
}

export default SectionFrame;
