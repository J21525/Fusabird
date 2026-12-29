import Text from '../Atoms/generalText.jsx';
import LazyImage from '../Atoms/generalLazyImage.jsx';
import '../Molecules/TopResultCard.css';

// Featured search result: cover, title, subtitle and actions (children)
function TopResultCard({ cover, coverShape = 'square', title, subtitle, children }) {
  return (
    <section className="top-result">
      <LazyImage className={`top-result-cover ${coverShape}`} src={cover} />
      <div className="top-result-info">
        <Text text={title} variant="section" />
        <Text text={subtitle} />
      </div>
      <div className="top-result-actions">{children}</div>
    </section>
  );
}

export default TopResultCard;
