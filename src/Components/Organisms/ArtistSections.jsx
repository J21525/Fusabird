import { useEffect, useRef, useState } from 'react';
import IconButton from '../Atoms/generalIconButton.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import LazyImage from '../Atoms/generalLazyImage.jsx';
import Text from '../Atoms/generalText.jsx';
import Dialog from '../Molecules/Dialog.jsx';
import ExternalLinks from '../Molecules/ExternalLinks.jsx';
import CardGrid from './CardGrid.jsx';
import { usePlayback } from '../../hooks/usePlayback.js';
import { usePlayer } from '../../hooks/usePlayer.js';
import { getCoverArtUrl } from '../../services/subsonicClient.js';
import { mapVideoToCard } from '../../utils/mappers.js';
import { t } from '../../i18n/index.js';
import './ArtistSections.css';

// A credit with its addresses as links
function Credit({ text, className = '' }) {
  return (
    <p className={`artist-credit ${className}`.trim()}>
      {text.split(/(https?:\/\/\S+)/).map((part, index) =>
        index % 2 === 1 ? (
          <a key={part} href={part} target="_blank" rel="noreferrer noopener">
            {t('Original page')}
          </a>
        ) : (
          part
        ),
      )}
    </p>
  );
}

const creditsOf = (profile) =>
  [
    [t('Photo'), profile?.photo?.credit],
    [t('Banner'), profile?.banner?.credit],
    [t('Logo'), profile?.logo?.credit],
  ].filter(([, credit]) => credit);

export function ArtistAbout({ profile, links }) {
  return (
    <div className="artist-about">
      {profile?.bio && (
        <section>
          <Text text={t('Biography')} variant="section" />
          <p className="artist-bio">{profile.bio}</p>
          {(profile.bioCredit || profile.bioSource) && <Credit text={[profile.bioCredit || t('Source'), profile.bioSource].filter(Boolean).join(' · ')} />}
        </section>
      )}
      {profile?.aliases.length > 0 && (
        <section>
          <Text text={t('Other names')} variant="section" />
          <p className="artist-bio">{profile.aliases.join(' · ')}</p>
        </section>
      )}
      {creditsOf(profile).length > 0 && (
        <section>
          <Text text={t('Images')} variant="section" />
          {creditsOf(profile).map(([label, credit]) => (
            <Credit key={label} text={`${label}: ${credit}`} />
          ))}
        </section>
      )}
      <ExternalLinks links={links} />
    </div>
  );
}

export function ArtistGallery({ name, images }) {
  const [open, setOpen] = useState(null);
  const image = open === null ? null : images[open];
  const move = (step) => setOpen((current) => (current + step + images.length) % images.length);

  return (
    <>
      <ul className="artist-gallery">
        {images.map(({ cover }, index) => (
          <li key={cover}>
            <button type="button" aria-label={t('Open photo {number} of {total}', { number: index + 1, total: images.length })} onClick={() => setOpen(index)}>
              <LazyImage src={getCoverArtUrl(cover, 500)} />
            </button>
          </li>
        ))}
      </ul>
      {image && (
        <Dialog
          title={name}
          onClose={() => setOpen(null)}
          footer={
            <>
              <Credit text={image.credit} className="artist-photo-credit" />
              <IconButton icon="chevron-left" label={t('Previous photo')} disabled={images.length < 2} onClick={() => move(-1)} />
              <span aria-live="polite">{`${open + 1} / ${images.length}`}</span>
              <IconButton icon="chevron-right" label={t('Next photo')} disabled={images.length < 2} onClick={() => move(1)} />
            </>
          }
        >
          <img className="artist-photo" src={getCoverArtUrl(image.cover, 1200)} alt={t('Photo of {name}', { name })} />
        </Dialog>
      )}
    </>
  );
}

// A video that no song uses, with its own sound
function LooseVideo({ video, onClose }) {
  const { isPlaying, togglePlay } = usePlayback();
  const pauseRef = useRef(isPlaying ? togglePlay : null);
  useEffect(() => {
    pauseRef.current?.();
    pauseRef.current = null;
  }, []);
  return (
    <Dialog title={video.title} onClose={onClose}>
      <video className="artist-video" src={video.url} poster={video.thumbnail ?? undefined} controls autoPlay playsInline />
    </Dialog>
  );
}

// songs: every song of the artist. videos: entries of the video catalog
export function ArtistVideos({ songs, videos }) {
  const { playItem } = usePlayer();
  const [loose, setLoose] = useState(null);
  const songById = new Map(songs.map((song) => [song.id, song]));
  const songOf = (video) => video.songs.map((id) => songById.get(id)).find(Boolean);
  const cards = videos.filter(songOf).map((video) => mapVideoToCard(songOf(video), video));
  const others = videos.filter((video) => !songOf(video));

  return (
    <>
      {cards.length > 0 && <div className="artist-videos"><CardGrid items={cards} onPlayItem={playItem} /></div>}
      {others.length > 0 && (
        <section className="page-section">
          <Text text={t('Videos without a song')} variant="section" />
          <ul className="artist-loose">
            {others.map((video) => (
              <li key={video.key}>
                <button type="button" onClick={() => setLoose(video)}>
                  <span className="artist-loose-frame">
                    {video.thumbnail && <img src={video.thumbnail} alt="" loading="lazy" />}
                    <Icon name="play" size={28} />
                  </span>
                  {video.title}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {loose && <LooseVideo video={loose} onClose={() => setLoose(null)} />}
    </>
  );
}
