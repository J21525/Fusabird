import { useEffect, useRef, useState } from 'react';
import Button from '../Atoms/generalbutton.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import LazyImage from '../Atoms/generalLazyImage.jsx';
import Skeleton from '../Atoms/generalSkeleton.jsx';
import { useRemoteData } from '../../hooks/useRemoteData.js';
import { profileName } from '../../utils/profileStorage.js';
import { useDialogFocus } from '../../hooks/useDialogFocus.js';
import { useAuth } from '../../hooks/useAuth.js';
import { loadWrappedPlays } from '../../services/statsService.js';
import { getCoverArtUrl } from '../../services/subsonicClient.js';
import { decadeLabel } from '../../config/mixCatalog.js';
import { downloadWrappedImage } from '../../utils/wrappedImage.js';
import {
  formatDuration,
  listenerPersona,
  summarizeHabits,
  summarizePlays,
} from '../../utils/statsAggregation.js';
import '../Organisms/WrappedStory.css';

const SLIDE_SECONDS = 8;
const number = (value) => value.toLocaleString('en');
const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

// Number that counts up to its value
function CountUp({ value }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / 1400);
      setShown(Math.round(value * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{number(shown)}</>;
}

// List revealed row by row
function Reveal({ items }) {
  return (
    <ol className="wrapped-reveal">
      {items.map((item, index) => (
        <li key={item.key} style={{ '--i': index }}>
          <span className="wrapped-reveal-position">{index + 1}</span>
          <LazyImage className={`wrapped-reveal-cover${item.round ? ' round' : ''}`} src={item.cover} />
          <span className="wrapped-reveal-text">
            <strong>{item.title}</strong>
            {item.subtitle && <small>{item.subtitle}</small>}
          </span>
          <span className="wrapped-reveal-value">{item.value}</span>
        </li>
      ))}
    </ol>
  );
}

// Builds the slides from the plays in the period
const buildSlides = ({ summary, habits, persona, name, periodLabel, onDownload, onCopy, copied }) => {
  const [topSong] = summary.topSongs;
  const [topArtist] = summary.topArtists;
  const [topGenre] = summary.topGenres;
  const [topDecade] = summary.topDecades;
  const movies = Math.max(1, Math.round(summary.minutes / 110));
  const artistShare = topArtist && summary.minutes ? Math.round((topArtist.seconds / 60 / summary.minutes) * 100) : 0;
  const maxGenre = Math.max(...summary.topGenres.slice(0, 5).map((genre) => genre.plays), 1);

  const slides = [
    {
      id: 'intro',
      hue: 285,
      render: () => (
        <>
          <span className="wrapped-kicker">{name}</span>
          <h2 className="wrapped-title">Your music,<br />{periodLabel}</h2>
          <p className="wrapped-text">Let's see how it sounded.</p>
        </>
      ),
    },
    {
      id: 'minutes',
      hue: 200,
      render: () => (
        <>
          <p className="wrapped-text">You listened to</p>
          <p className="wrapped-huge"><CountUp value={summary.minutes} /></p>
          <p className="wrapped-title small">minutes of music</p>
          <p className="wrapped-text">
            {formatDuration(summary.minutes)}: like watching {number(movies)} {movies === 1 ? 'movie' : 'movies'} back to back.
          </p>
          <p className="wrapped-chip">{number(summary.totalPlays)} plays · {number(summary.uniqueSongs)} unique songs</p>
        </>
      ),
    },
  ];

  if (topArtist) {
    slides.push({
      id: 'top-artist',
      hue: 15,
      render: () => (
        <>
          <p className="wrapped-text">Your number 1 artist was</p>
          {topArtist.id && <LazyImage className="wrapped-hero-cover round" src={getCoverArtUrl(`ar-${topArtist.id}`, 500)} />}
          <h2 className="wrapped-title">{topArtist.name}</h2>
          <p className="wrapped-text">
            {number(topArtist.plays)} plays{artistShare > 0 ? ` · ${artistShare}% of your listening time` : ''}
          </p>
        </>
      ),
    });
    slides.push({
      id: 'artists',
      hue: 340,
      render: () => (
        <>
          <h2 className="wrapped-title small">Your top artists</h2>
          <Reveal
            items={summary.topArtists.slice(0, 5).map((artist) => ({
              key: artist.id ?? artist.name,
              title: artist.name,
              cover: artist.id ? getCoverArtUrl(`ar-${artist.id}`, 100) : '',
              round: true,
              value: number(artist.plays),
            }))}
          />
        </>
      ),
    });
  }

  if (topSong) {
    slides.push({
      id: 'top-song',
      hue: 150,
      render: () => (
        <>
          <p className="wrapped-text">Your song of the period</p>
          <LazyImage className="wrapped-hero-cover" src={getCoverArtUrl(`al-${topSong.albumId}`, 500)} />
          <h2 className="wrapped-title small">{topSong.title}</h2>
          <p className="wrapped-text">{topSong.artist} · {number(topSong.plays)} plays</p>
        </>
      ),
    });
    slides.push({
      id: 'songs',
      hue: 255,
      render: () => (
        <>
          <h2 className="wrapped-title small">Your top songs</h2>
          <Reveal
            items={summary.topSongs.slice(0, 5).map((song) => ({
              key: song.id,
              title: song.title,
              subtitle: song.artist,
              cover: getCoverArtUrl(`al-${song.albumId}`, 100),
              value: number(song.plays),
            }))}
          />
        </>
      ),
    });
  }

  if (topGenre) {
    slides.push({
      id: 'genres',
      hue: 45,
      render: () => (
        <>
          <p className="wrapped-text">Your favorite genre</p>
          <h2 className="wrapped-title">{topGenre.name}</h2>
          <div className="wrapped-bubbles">
            {summary.topGenres.slice(0, 5).map((genre, index) => (
              <span
                key={genre.name}
                className="wrapped-bubble"
                style={{ '--size': `${72 + 96 * (genre.plays / maxGenre)}px`, '--i': index }}
              >
                {genre.name}
              </span>
            ))}
          </div>
          {topDecade && <p className="wrapped-text">And your favorite era: the {decadeLabel(topDecade.decade)}.</p>}
        </>
      ),
    });
  }

  slides.push({
    id: 'persona',
    hue: 300,
    render: () => (
      <>
        <p className="wrapped-text">Your listening personality</p>
        <img className="wrapped-character" src={`/images/fusa-${persona.drawing}.svg`} alt="" width="200" height="190" />
        <h2 className="wrapped-title">{persona.name}</h2>
        <p className="wrapped-text">{persona.text}</p>
      </>
    ),
  });

  if (habits) {
    const maxDay = Math.max(...habits.byWeekday, 1);
    slides.push({
      id: 'habits',
      hue: 225,
      render: () => (
        <>
          <p className="wrapped-text">You listened to music on</p>
          <p className="wrapped-huge"><CountUp value={habits.activeDays} /></p>
          <p className="wrapped-title small">different days</p>
          <div className="wrapped-weekdays" aria-label="Plays by weekday">
            {habits.byWeekday.map((count, day) => (
              <div key={WEEKDAY_LABELS[day] + day} className="wrapped-weekday">
                <span className="wrapped-weekday-bar" style={{ '--h': `${Math.max(6, (count / maxDay) * 100)}%`, '--i': day }} />
                <span>{WEEKDAY_LABELS[day]}</span>
              </div>
            ))}
          </div>
          <p className="wrapped-text">
            Favorite day: {habits.topWeekdayName} · peak hour: {String(habits.topHour).padStart(2, '0')}:00
          </p>
        </>
      ),
    });
  }

  slides.push({
    id: 'summary',
    hue: 320,
    isLast: true,
    render: () => (
      <>
        <h2 className="wrapped-title small">Your summary</h2>
        <div className="wrapped-summary">
          <p><strong>{number(summary.minutes)}</strong> minutes · <strong>{number(summary.totalPlays)}</strong> plays</p>
          {topArtist && <p>Artist: <strong>{topArtist.name}</strong></p>}
          {topSong && <p>Song: <strong>{topSong.title}</strong></p>}
          {topGenre && <p>Genre: <strong>{topGenre.name}</strong></p>}
          <p>Personality: <strong>{persona.name}</strong></p>
        </div>
        <div className="wrapped-actions">
          <Button text="Download image" variant="primary" onClick={onDownload} />
          <Button text={copied ? 'Copied' : 'Copy text'} onClick={onCopy} />
        </div>
      </>
    ),
  });

  return slides;
};

const SOURCE_NOTES = {
  'server-approx': 'Approximate: based on the last play date kept by the server (each song counts once).',
  server: 'Data from your account.',
  page: "Data from your listening history.",
};

// Story-style presentation: portrait card with self-advancing progress bars. Tap the left or right side to move,
// hold to pause.
function WrappedStory({ period, onClose }) {
  const { activeProfile } = useAuth();
  const { data, isLoading, error } = useRemoteData(loadWrappedPlays, {
    from: period.from,
    to: period.to,
    source: period.source,
    isAll: period.isAll,
  });
  const [index, setIndex] = useState(0);
  const [isHeld, setIsHeld] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const dialogRef = useRef(null);
  useDialogFocus(dialogRef);
  const [copied, setCopied] = useState(false);
  const [progress, setProgress] = useState(0); // 0..1 within the current slide
  const progressRef = useRef(0);
  const holdTimerRef = useRef(null);

  const name = activeProfile ? profileName(activeProfile) : 'You';
  const summary = data ? summarizePlays(data.plays, 10) : null;
  // Times of day are only known with the dated history
  const habits = data?.source === 'page' ? summarizeHabits(data.plays) : null;
  const persona = summary ? listenerPersona(summary, habits) : null;
  const periodLabel = period.label;

  const summaryText = summary
    ? [
        `Wrapped for ${name} — ${periodLabel}`,
        `${number(summary.minutes)} minutes · ${number(summary.totalPlays)} plays`,
        summary.topArtists[0] && `Artist: ${summary.topArtists[0].name}`,
        summary.topSongs[0] && `Song: ${summary.topSongs[0].title} — ${summary.topSongs[0].artist}`,
        summary.topGenres[0] && `Genre: ${summary.topGenres[0].name}`,
        persona && `Personality: ${persona.name}`,
      ].filter(Boolean).join('\n')
    : '';

  const slides = summary && summary.totalPlays > 0
    ? buildSlides({
        summary, habits, persona, name, periodLabel, copied,
        onDownload: () => downloadWrappedImage({ name, periodLabel, summary, persona }),
        onCopy: async () => {
          try {
            await navigator.clipboard.writeText(summaryText);
            setCopied(true);
          } catch {
            setCopied(false);
          }
        },
      })
    : [];

  const lastIndex = Math.max(0, slides.length - 1);
  const goTo = (next) => {
    progressRef.current = 0;
    setProgress(0);
    setIndex(Math.min(lastIndex, Math.max(0, next)));
  };

  // Advances on its own timer instead of CSS animations: the reduced-motion rules (system or app setting)
  // shorten those to almost 0 ms, which would skip through every slide at once.
  const slideCount = slides.length;
  const isOnLastSlide = index >= lastIndex;
  useEffect(() => {
    if (isHeld || isPaused || slideCount === 0 || isOnLastSlide) return undefined;
    let frame;
    let previous = performance.now();
    const tick = (now) => {
      // Ignore the time jump after the tab was hidden, so it doesn't skip ahead
      const elapsed = Math.min(now - previous, 250);
      previous = now;
      progressRef.current += elapsed / (SLIDE_SECONDS * 1000);
      if (progressRef.current >= 1) {
        progressRef.current = 0;
        setProgress(0);
        setIndex((current) => Math.min(lastIndex, current + 1));
      } else {
        // Re-render on ~1% steps rather than every frame
        setProgress((current) => (progressRef.current - current > 0.01 ? progressRef.current : current));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isHeld, isPaused, slideCount, isOnLastSlide, index, lastIndex]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      progressRef.current = 0;
      setProgress(0);
      setIndex((current) => Math.min(lastIndex, Math.max(0, current + step)));
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, lastIndex]);

  // Hold to pause; a short tap changes slide
  const pressStart = useRef(0);
  const handlePointerDown = () => {
    pressStart.current = Date.now();
    holdTimerRef.current = setTimeout(() => setIsHeld(true), 220);
  };
  const handlePointerUp = (event) => {
    clearTimeout(holdTimerRef.current);
    setIsHeld(false);
    if (Date.now() - pressStart.current >= 220) return; // it was a pause, not a tap
    if (event.target.closest('button, a')) return;
    const { left, width } = event.currentTarget.getBoundingClientRect();
    goTo(event.clientX - left < width * 0.3 ? index - 1 : index + 1);
  };

  const slide = slides[index];
  let body;
  if (isLoading) {
    body = (
      <div className="wrapped-loading" role="status" aria-label="Preparing your Wrapped">
        <Skeleton width={140} height={16} />
        <Skeleton shape="block" width={220} height={90} />
        <Skeleton shape="block" width="80%" height={120} />
      </div>
    );
  } else if (error) {
    body = <p className="wrapped-text">The Wrapped couldn't be created. Please try again.</p>;
  } else if (!slide) {
    body = (
      <>
        <h2 className="wrapped-title small">No plays in this period</h2>
        <p className="wrapped-text">
          {period.source === 'page'
            ? 'Your history starts when you began using Fusabird. Try “All time”, another source, or listen to something and come back later.'
            : 'There are no plays for your account in this period. Try “All time” or another source.'}
        </p>
      </>
    );
  } else {
    body = slide.render();
  }

  return (
    <div className="wrapped-overlay" role="dialog" aria-modal="true" aria-label="Wrapped" ref={dialogRef} tabIndex={-1}>
      <div className="wrapped-card" style={{ '--wrapped-hue': slide?.hue ?? 270 }}>
        <div className="wrapped-blobs" aria-hidden="true" />

        <div className="wrapped-top">
          <div className="wrapped-bars" aria-hidden="true">
            {slides.map((item, barIndex) => (
              <span key={item.id} className="wrapped-bar">
                <span
                  className="wrapped-bar-fill"
                  style={{ width: `${barIndex < index || (item.isLast && barIndex === index) ? 100 : barIndex === index ? progress * 100 : 0}%` }}
                />
              </span>
            ))}
          </div>
          {slides.length > 1 && (
            <IconButton
              icon={isPaused ? 'play' : 'pause'}
              label={isPaused ? 'Continue the slides' : 'Pause the slides'}
              onClick={() => setIsPaused((paused) => !paused)}
            />
          )}
          <IconButton icon="close" label="Close Wrapped" onClick={onClose} />
        </div>

        <div className="wrapped-live" aria-live="polite">
          <div
            className="wrapped-stage"
            key={slide?.id ?? 'state'}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => {
              clearTimeout(holdTimerRef.current);
              setIsHeld(false);
            }}
          >
            {body}
          </div>
        </div>

        <p className="wrapped-source">{data && SOURCE_NOTES[data.source]}</p>
      </div>
    </div>
  );
}

export default WrappedStory;
