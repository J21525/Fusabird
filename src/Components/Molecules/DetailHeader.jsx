import Text from '../Atoms/generalText.jsx';
import '../Molecules/DetailHeader.css';

// image, heading and meta are ready-made elements (e.g. <CoverImage ... />). heading: instead of the title as text
function DetailHeader({ image, label, title, heading, meta, children }) {
  return (
    <header className="detail-header">
      {image}
      <div className="detail-header-info">
        {label && <Text text={label} variant="label" />}
        {heading ?? <Text text={title} variant="main" />}
        {meta}
        {children && <div className="detail-header-actions">{children}</div>}
      </div>
    </header>
  );
}

export default DetailHeader;
