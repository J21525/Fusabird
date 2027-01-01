import { useEffect, useRef } from 'react';
import Text from '../Atoms/generalText.jsx';
import EmptyState from '../Molecules/EmptyState.jsx';
import { useRemoteData } from '../../hooks/useRemoteData.js';
import { getLyrics } from '../../services/musicService';
import { scrollElementInContainer } from '../../utils/scrollToElement.js';
import { t } from '../../i18n/index.js';
import '../Organisms/LyricsView.css';

// Lyrics. Synced lyrics highlight and center the current line; clicking a line seeks to it (onSeek takes seconds).
// variant: 'panel' (side panel) | 'screen' (now-playing screen, large and centered)
function LyricsView({ trackId, currentTime, onSeek, variant = 'panel' }) {
  const { data: lyrics, isLoading } = useRemoteData(getLyrics, trackId);
  const scrollRef = useRef(null);
  const activeLineRef = useRef(null);

  const currentMs = currentTime * 1000;
  const activeIndex = lyrics?.isSynced
    ? lyrics.lines.findLastIndex((line) => line.startMs <= currentMs)
    : -1;

  useEffect(() => {
    scrollElementInContainer(scrollRef.current, activeLineRef.current);
  }, [activeIndex]);

  if (isLoading) return <Text text={t('Looking for lyrics...')} />;
  if (!lyrics) return <EmptyState message={t('No lyrics available for this song.')} mood="listening" isSmall />;

  // Lines fade with their distance from the current one
  const lineOpacity = (index) => {
    if (!lyrics.isSynced || variant !== 'screen') return undefined;
    const distance = Math.abs(index - Math.max(activeIndex, 0));
    return Math.max(0.18, 1 - distance * 0.22);
  };

  return (
    <div className={`lyrics-view ${variant}`} ref={scrollRef}>
      <ul className={`lyrics-list${lyrics.isSynced ? '' : ' plain'}`}>
        {lyrics.lines.map((line, index) => (
          <li key={index} ref={index === activeIndex ? activeLineRef : null}>
            {lyrics.isSynced ? (
              <button
                type="button"
                className={`lyrics-line${index === activeIndex ? ' active' : ''}`}
                style={{ '--line-opacity': lineOpacity(index) }}
                onClick={() => onSeek(line.startMs / 1000)}
              >
                {line.text || '♪'}
              </button>
            ) : (
              <span className="lyrics-line">{line.text}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default LyricsView;
