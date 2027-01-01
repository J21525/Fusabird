import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Button from '../Atoms/generalbutton.jsx';
import Text from '../Atoms/generalText.jsx';
import EmptyState from '../Molecules/EmptyState.jsx';
import StatCard from '../Molecules/StatCard.jsx';
import { getVideoHealth } from '../../services/adminService.js';
import { locale, plural, t } from '../../i18n/index.js';
import '../Organisms/VideoSyncPanel.css';

const PAGE_SIZE = 10;

const number = (value) => value.toLocaleString(locale);
const PROBLEMS = {
  unreadable: () => t('The file is damaged or has no video.'),
  codec: ({ codec }) => t('Uses {codec} video. Many devices only play H.264 smoothly.', { codec: codec.toUpperCase() }),
  color: () => t('Uses 10-bit or 4:2:2 color. Some browsers can’t play it.'),
  index: () => t('The index is at the end of the file, so it starts later. This can be repaired without converting.'),
  bitrate: ({ kbps }) => t('Needs {speed} Mbit/s. That is a lot for Wi-Fi or remote use.', { speed: Math.round(kbps / 100) / 10 }),
  keyframes: ({ keyframeGap }) => t('Up to {count} s between keyframes, so jumps in the song are slow.', { count: Math.round(keyframeGap) }),
};

const format = ({ codec, width, height, fps, kbps }) =>
  codec && [codec.toUpperCase(), `${width}×${height}`, fps > 0 && `${Math.round(fps)} fps`, kbps > 0 && `${number(kbps)} kbit/s`].filter(Boolean).join(' · ');

// Administration → Videos: the videos that may play badly, and which ones have lighter versions
function VideoHealthPanel({ entries }) {
  const { data: videos, error, isFetching, refetch } = useQuery({ queryKey: ['video-health'], queryFn: getVideoHealth, staleTime: 0 });
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const byKey = new Map(entries.map((entry) => [entry.key, entry]));
  const flagged = (videos ?? []).filter((video) => video.problems.length > 0);
  const having = (version) => number(entries.filter((entry) => entry[version]).length);

  return (
    <section className="video-sync-panel">
      <Text text={t('Video health')} variant="section" />
      <div className="stats-grid">
        <StatCard label={t('To review')} value={videos ? number(flagged.length) : '—'} hint={videos ? plural(videos.length, '{count} checked', '{count} checked||videos') : undefined} />
        <StatCard label={t('With a 720p version')} value={having('mediumUrl')} />
        <StatCard label={t('With a lite version')} value={having('liteUrl')} />
      </div>

      {error && <p className="admin-status is-error" role="alert">{error.message}</p>}
      {videos && flagged.length === 0 && <EmptyState message={t('No problems found.')} mood="found" isSmall />}
      {flagged.length > 0 && (
        <ul className="video-list">
          {flagged.slice(0, visibleCount).map((video) => {
            const entry = byKey.get(video.path);
            return (
              <li key={video.path}>
                <div className="video-list-row">
                  {entry?.thumbnail ? <img src={entry.thumbnail} alt="" loading="lazy" /> : <span className="video-list-blank" />}
                  <div className="video-list-text">
                    <strong>{entry?.title ?? video.path}</strong>
                    <span>{[entry?.artist, format(video)].filter(Boolean).join(' · ')}</span>
                    {video.problems.map((problem) => (
                      <small key={problem} className="is-wrapping">{PROBLEMS[problem]?.(video) ?? problem}</small>
                    ))}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className="video-sync-actions">
        {flagged.length > visibleCount && (
          <Button text={t('Show more ({count} left)', { count: flagged.length - visibleCount })} onClick={() => setVisibleCount(visibleCount + PAGE_SIZE)} />
        )}
        <Button text={t('Refresh')} icon="refresh" onClick={() => refetch()} disabled={isFetching} />
      </div>
      <Text text={t('Each library scan checks the new videos. To repair them or create lighter versions, use the script in tools/video-compressor, and then scan the library.')} />
    </section>
  );
}

export default VideoHealthPanel;
