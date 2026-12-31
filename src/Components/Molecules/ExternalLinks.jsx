import Text from '../Atoms/generalText.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import { t } from '../../i18n/index.js';
import '../Molecules/ExternalLinks.css';

function ExternalLinks({ links, title = t('External links') }) {
  if (!links || links.length === 0) return null;

  return (
    <section className="external-links">
      <Text text={title} variant="label" />
      <ul className="external-links-list">
        {links.map((link) => (
          <li key={link.id}>
            <a href={link.url} target="_blank" rel="noreferrer noopener" className="pill-link">
              {link.label}
              <Icon name="external-link" size={14} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default ExternalLinks;
