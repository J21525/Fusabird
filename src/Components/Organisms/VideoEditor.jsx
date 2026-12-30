import { useEffect, useRef, useState } from 'react';
import Button from '../Atoms/generalbutton.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import Text from '../Atoms/generalText.jsx';
import TextField from '../Atoms/generalTextField.jsx';
import Toggle from '../Atoms/generalToggle.jsx';
import SettingRow from '../Molecules/SettingRow.jsx';
import { SYNC_ADJUST_STEPS } from '../../config/musicVideos.js';
import { usePlayback } from '../../hooks/usePlayback.js';
import { useVideoSync } from '../../hooks/useVideoSync.js';
import { updateVideos } from '../../services/adminService.js';
import { getSong, searchSongs } from '../../services/musicService.js';
import { refreshVideoIndex } from '../../services/musicVideoService.js';
import { getStreamUrl } from '../../services/subsonicClient.js';

const MAX_DELAY = 3600;
const SEARCH_DELAY_MS = 300;
const MAX_RESULTS = 6;

const round = (value) => Math.round(value * 100) / 100;
// Accepts a decimal comma
const toNumber = (text) => (text.trim() === '' ? NaN : Number(text.trim().replace(',', '.')));
// The title without what is usually added to it, such as "(Official Video)"
const toSuggestion = (title) => title.replace(/\s*[([{].*$/, '').trim() || title;
const songLabel = (song) => [song.title, song.artist, song.album].filter(Boolean).join(' · ');

// Edits one video: its song, delay, speed and loop, with the song playing over the video. Everything is saved in the
// server's database, for every user.
function VideoEditor({ entry, onClose }) {
  const { isPlaying, togglePlay } = usePlayback();
  const videoRef = useRef(null);
  const audioRef = useRef(null);
  const initial = { delay: round(entry.offset + entry.adjust), rate: round(entry.rate * 1000) / 1000 };
  const [delay, setDelay] = useState(String(initial.delay));
  const [rate, setRate] = useState(String(initial.rate));
  const [loop, setLoop] = useState(entry.loop);
  const [linkedSong, setLinkedSong] = useState(entry.linkedSong);
  const [song, setSong] = useState(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const songId = linkedSong ?? entry.songs[0] ?? null;
  const delayValue = toNumber(delay);
  const rateValue = toNumber(rate);
  const delayError = Math.abs(delayValue) <= MAX_DELAY ? '' : `Enter a number of seconds between -${MAX_DELAY} and ${MAX_DELAY}.`;
  const rateError = rateValue >= 0.25 && rateValue <= 4 ? '' : 'Enter a number between 0.25 and 4.';
  const isValid = !delayError && !rateError;

  useEffect(() => {
    let isCurrent = true;
    if (songId) getSong(songId).then((found) => isCurrent && setSong(found)).catch(() => {});
    return () => {
      isCurrent = false;
    };
  }, [songId]);

  // Without a song, the ones with a similar name are suggested
  const searchText = query.trim() || (songId ? '' : toSuggestion(entry.title));
  useEffect(() => {
    const text = searchText;
    if (!text) return undefined;
    let isCurrent = true;
    const timer = setTimeout(() => {
      searchSongs(text, MAX_RESULTS).then((found) => isCurrent && setResults(found)).catch(() => {});
    }, SEARCH_DELAY_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [searchText]);

  const getAudio = () => audioRef.current;
  useVideoSync(videoRef, {
    enabled: Boolean(songId) && isValid,
    getAudio,
    offset: isValid ? delayValue : 0,
    rate: isValid ? rateValue : 1,
    loop,
    audioWaitsVideo: false,
    videoWaitsAudio: true,
  });

  // Shows each change at once; small ones would otherwise be corrected little by little with the playback speed
  useEffect(() => {
    if (!isValid || !videoRef.current || !audioRef.current) return;
    videoRef.current.currentTime = Math.max(0, delayValue + audioRef.current.currentTime * rateValue);
  }, [isValid, delayValue, rateValue]);

  const chooseSong = (found) => {
    setLinkedSong(found.id);
    setSong(found);
    setQuery('');
    setResults([]);
  };

  const save = async (changes) => {
    setIsSaving(true);
    setError('');
    try {
      await updateVideos({ items: [{ path: entry.key, ...changes }] });
      await refreshVideoIndex();
      onClose();
    } catch (caught) {
      setError(caught.message);
      setIsSaving(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!isValid) return;
    const isTimingChanged = delayValue !== initial.delay || rateValue !== initial.rate;
    save({
      ...(isTimingChanged ? { manual: { offset: delayValue, rate: rateValue } } : {}),
      ...(loop !== entry.loop ? { loop } : {}),
      ...(linkedSong !== entry.linkedSong ? { song: linkedSong } : {}),
    });
  };

  const isMatchedByName = !linkedSong;
  const limits = [entry.onlyAlbum && `the album “${entry.onlyAlbum}”`, entry.onlyYear && `the year ${entry.onlyYear}`].filter(Boolean);
  const visibleResults = searchText ? results : [];

  return (
    <form className="video-editor" onSubmit={handleSubmit} aria-label={`Edit ${entry.title}`}>
      <div className="video-editor-preview">
        <video ref={videoRef} src={entry.liteUrl ?? entry.mediumUrl ?? entry.url} poster={entry.thumbnail ?? undefined} muted playsInline preload="metadata" />
        {songId ? (
          <audio
            ref={audioRef}
            src={getStreamUrl(songId)}
            controls
            preload="metadata"
            aria-label="Song for the preview"
            onPlay={() => isPlaying && togglePlay()}
          />
        ) : (
          <p className="video-sync-message">Choose a song to see the preview.</p>
        )}
      </div>

      <div className="video-editor-fields">
        <div>
          <TextField id="video-song" label="Search for another song" value={query} onChange={setQuery} autoComplete="off" />
          <p className="video-sync-message">
            {songId ? `Song: ${song ? songLabel(song) : 'Loading…'} (${isMatchedByName ? 'found by name' : 'chosen by hand'})` : visibleResults.length > 0 && !query.trim() ? 'No song has this name. These are similar:' : 'No song has this name. Search for it here.'}
          </p>
          {visibleResults.length > 0 && (
            <ul className="video-editor-results" aria-label="Songs found">
              {visibleResults.map((found) => (
                <li key={found.id}>
                  <button type="button" onClick={() => chooseSong(found)}>{songLabel(found)}</button>
                </li>
              ))}
            </ul>
          )}
          {!isMatchedByName && <Button text="Find the song by name" onClick={() => setLinkedSong(null)} />}
          {limits.length > 0 && isMatchedByName && (
            <p className="video-sync-message">
              Only for songs from {limits.join(' and ')}, as its old file name said.{' '}
              <button type="button" className="video-editor-link" onClick={() => save({ limits: null })} disabled={isSaving}>
                Remove this limit
              </button>
            </p>
          )}
        </div>

        <div className="video-editor-timing">
          <TextField id="video-delay" label="Delay (seconds)" value={delay} onChange={setDelay} error={delayError} autoComplete="off" />
          <TextField id="video-rate" label="Speed" value={rate} onChange={setRate} error={rateError} autoComplete="off" />
        </div>
        <div className="video-sync-actions" role="group" aria-label="Change the delay">
          {SYNC_ADJUST_STEPS.map((step) => (
            <Button
              key={step}
              text={`${step > 0 ? '+' : ''}${step} s`}
              onClick={() => setDelay(String(round((Number.isFinite(delayValue) ? delayValue : 0) + step)))}
            />
          ))}
        </div>
        <Text text="The delay is the second of the video where the song starts: more moves the video ahead. A negative delay makes the video wait." />

        <SettingRow title="Loop" description="Repeats the video when it is shorter than the song.">
          <Toggle checked={loop} onChange={setLoop} label="Loop" />
        </SettingRow>

        {error && <p className="admin-status is-error" role="alert">{error}</p>}
        <div className="video-sync-actions">
          <Button text="Save" variant="primary" submit disabled={!isValid || isSaving} />
          <Button text="Cancel" onClick={onClose} disabled={isSaving} />
          {entry.source === 'manual' && (
            <Button text="Use automatic sync" onClick={() => save({ manual: null })} disabled={isSaving} />
          )}
          <a className="video-editor-open" href={entry.url} target="_blank" rel="noreferrer">
            <Icon name="video" size={16} /> Open the file
          </a>
        </div>
      </div>
    </form>
  );
}

export default VideoEditor;
