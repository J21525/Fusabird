import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Button from '../Atoms/generalbutton.jsx';
import Text from '../Atoms/generalText.jsx';
import StatCard from '../Molecules/StatCard.jsx';
import { getVideoHealth } from '../../services/adminService.js';
import '../Organisms/VideoSyncPanel.css';

const PAGE_SIZE = 10;

const number = (value) => value.toLocaleString('en');
const PROBLEMS = {
  unreadable: () => 'The file is damaged or has no video.',
  codec: ({ codec }) => `Uses ${codec.toUpperCase()} video. Many devices only play H.264 smoothly.`,
  color: () => 'Uses 10-bit or 4:2:2 color. Some browsers can’t play it.',
  index: () => 'The index is at the end of the file, so it starts later. This can be repaired without converting.',
  bitrate: ({ kbps }) => `Needs ${number(Math.round(kbps / 100) / 10)} Mbit/s. That is a lot for Wi-Fi or remote use.`,
  keyframes: ({ keyframeGap }) => `Up to ${Math.round(keyframeGap)} s between keyframes, so jumps in the song are slow.`,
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
      <Text text="Video health" variant="section" />
      <div className="stats-grid">
        <StatCard label="To review" value={videos ? number(flagged.length) : '—'} hint={videos ? `${number(videos.length)} checked` : undefined} />
        <StatCard label="With a 720p version" value={having('mediumUrl')} />
        <StatCard label="With a lite version" value={having('liteUrl')} />
      </div>

      {error && <p className="admin-status is-error" role="alert">{error.message}</p>}
      {videos && flagged.length === 0 && <p className="video-sync-message" role="status">No problems found.</p>}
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
          <Button text={`Show more (${flagged.length - visibleCount} left)`} onClick={() => setVisibleCount(visibleCount + PAGE_SIZE)} />
        )}
        <Button text="Refresh" icon="refresh" onClick={() => refetch()} disabled={isFetching} />
      </div>
      <Text text="Each library scan checks the new videos. To repair them or create lighter versions, use the script in tools/video-compressor, and then scan the library." />
    </section>
  );
}

export default VideoHealthPanel;
