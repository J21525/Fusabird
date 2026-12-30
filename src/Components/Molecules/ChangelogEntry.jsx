import { REPOSITORY_URL } from '../../config/about.js';
import { parseInline } from '../../utils/changelog.js';

const TAGS = { code: 'code', strong: 'strong', em: 'em' };

function Inline({ text, version }) {
  return parseInline(text).map((part, index) => {
    if (part.type === 'link') {
      // Links to files of the project open the copy of that version
      const url = part.url.startsWith('https://') ? part.url : `${REPOSITORY_URL}/blob/v${version}/${part.url}`;
      return (
        <a key={index} href={url} target="_blank" rel="noreferrer">
          {part.text}
        </a>
      );
    }
    const Tag = TAGS[part.type];
    return Tag ? <Tag key={index}>{part.text}</Tag> : part.text;
  });
}

// Changes of one version, from CHANGELOG.md
function ChangelogEntry({ entry }) {
  return (
    <div className="changelog-entry">
      {entry.blocks.map((block, index) => {
        if (block.type === 'heading') return <h4 key={index}>{block.text}</h4>;
        if (block.type === 'code') return <pre key={index} className="admin-code">{block.text}</pre>;
        if (block.type === 'text') {
          return (
            <p key={index}>
              <Inline text={block.text} version={entry.version} />
            </p>
          );
        }
        return (
          <ul key={index}>
            {block.items.map((item) => (
              <li key={item}>
                <Inline text={item} version={entry.version} />
              </li>
            ))}
          </ul>
        );
      })}
    </div>
  );
}

export default ChangelogEntry;
