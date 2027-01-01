import { useState } from 'react';
import Button from '../Atoms/generalbutton.jsx';
import EmptyState from '../Molecules/EmptyState.jsx';
import Text from '../Atoms/generalText.jsx';
import TextField from '../Atoms/generalTextField.jsx';
import SegmentedControl from '../Molecules/SegmentedControl.jsx';
import VideoEditor from './VideoEditor.jsx';
import { needsAttention, videoStatus } from '../../services/videoSyncStore.js';
import { localized, t } from '../../i18n/index.js';

const PAGE_SIZE = 25;
const FILTERS = localized(() => [
  { value: 'attention', label: t('Need attention'), test: needsAttention },
  { value: 'manual', label: t('Manual'), test: (entry) => entry.source === 'manual' },
  { value: 'all', label: t('All'), test: () => true },
]);

const signed = (value) => `${value > 0 ? '+' : ''}${Math.round(value * 100) / 100} s`;
const details = (entry) => {
  const timing = entry.source === 'none' && entry.adjust === 0 ? null : signed(entry.offset + entry.adjust);
  const speed = entry.rate === 1 ? null : t('speed {rate}', { rate: Math.round(entry.rate * 1000) / 1000 });
  return [timing, speed, entry.loop && t('loop'), needsAttention(entry) && entry.sync?.message && t(entry.sync.message)].filter(Boolean).join(' · ');
};

// Every video, to change its song, delay, speed and loop
function VideoList({ entries }) {
  const [filter, setFilter] = useState(() => (entries.some(needsAttention) ? 'attention' : 'all'));
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [openKey, setOpenKey] = useState(null);

  const { test } = FILTERS.find((option) => option.value === filter);
  const text = query.trim().toLowerCase();
  // The open one stays in the list while it is being edited
  const matching = entries.filter((entry) => entry.key === openKey || (test(entry) && entry.key.toLowerCase().includes(text)));

  const showFrom = (change) => (value) => {
    change(value);
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <section className="video-sync-panel">
      <Text text={t('Sync of each video')} variant="section" />
      <div className="video-list-tools">
        <SegmentedControl label={t('Videos to show')} options={FILTERS} value={filter} onChange={showFrom(setFilter)} />
        <TextField id="video-search" label={t('Search')} value={query} onChange={showFrom(setQuery)} autoComplete="off" />
      </div>

      {matching.length === 0 ? (
        <EmptyState
          message={filter === 'attention' && !text ? t('All the videos are fine.') : t('No videos found.')}
          mood={filter === 'attention' && !text ? 'found' : 'searching'}
          isSmall
        />
      ) : (
        <ul className="video-list">
          {matching.slice(0, visibleCount).map((entry) => (
            <li key={entry.key}>
              <div className="video-list-row">
                {entry.thumbnail ? <img src={entry.thumbnail} alt="" loading="lazy" /> : <span className="video-list-blank" />}
                <div className="video-list-text">
                  <strong>{entry.title}</strong>
                  <span>{[entry.artist, entry.album].filter(Boolean).join(' · ')}</span>
                  <small className={needsAttention(entry) ? 'needs-attention' : undefined}>
                    {[videoStatus(entry), details(entry)].filter(Boolean).join(' · ')}
                  </small>
                </div>
                {openKey !== entry.key && <Button text={t('Edit')} onClick={() => setOpenKey(entry.key)} />}
              </div>
              {openKey === entry.key && <VideoEditor entry={entry} onClose={() => setOpenKey(null)} />}
            </li>
          ))}
        </ul>
      )}
      {matching.length > visibleCount && (
        <div className="video-sync-actions">
          <Button text={t('Show more ({count} left)', { count: matching.length - visibleCount })} onClick={() => setVisibleCount(visibleCount + PAGE_SIZE)} />
        </div>
      )}
    </section>
  );
}

export default VideoList;
