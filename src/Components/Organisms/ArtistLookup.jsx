import { useState } from 'react';
import Button from '../Atoms/generalbutton.jsx';
import Text from '../Atoms/generalText.jsx';
import { lookUpArtist, searchArtist } from '../../services/artistLookup.js';
import { t } from '../../i18n/index.js';

// Looks for an artist on the Internet and offers what it finds. onUse(part, found) copies a part to the form:
// 'bio', 'links' or 'photo'. onFound(found): the artist was chosen
function ArtistLookup({ name, onFound, onUse }) {
  const [candidates, setCandidates] = useState(null);
  const [found, setFound] = useState(null);
  const [used, setUsed] = useState([]);
  const [status, setStatus] = useState(''); // 'busy', 'failed' or ''

  const run = async (task) => {
    setStatus('busy');
    try {
      await task();
      setStatus('');
    } catch (error) {
      console.error(error);
      setStatus('failed');
    }
  };

  const search = () =>
    run(async () => {
      setFound(null);
      setUsed([]);
      setCandidates(await searchArtist(name));
    });
  const choose = (id) =>
    run(async () => {
      const result = await lookUpArtist(id);
      setFound(result);
      setCandidates(null);
      onFound(result);
    });
  const use = (part) =>
    run(async () => {
      await onUse(part, found);
      setUsed((current) => [...current, part]);
    });

  const isBusy = status === 'busy';
  const partButton = (part, label) => (
    <Button text={used.includes(part) ? t('Added to the form') : label} disabled={isBusy || used.includes(part)} onClick={() => use(part)} />
  );

  return (
    <section className="playlist-form">
      <Text text={t('Look on the Internet')} variant="song" />
      <Text text={t('The name of the artist is sent to MusicBrainz, and the rest comes from Wikipedia and Wikimedia Commons. Nothing is saved until you press Save.')} />
      <Button text={candidates || found ? t('Search again') : t('Search “{name}”', { name })} icon="search" disabled={isBusy} onClick={search} />
      <p className="artist-lookup-status" role="status">
        {isBusy && t('Searching…')}
        {status === 'failed' && t("The information couldn't be read. Check your connection, wait a moment and try again.")}
        {status === '' && candidates?.length === 0 && t('Nobody was found with that name.')}
      </p>

      {candidates?.length > 0 && (
        <>
          <Text text={t('Which one is it?')} />
          <ul className="artist-lookup-list">
            {candidates.map((artist) => (
              <li key={artist.id}>
                <span>
                  {artist.name}
                  {artist.details && <span className="playlist-person-login">{artist.details}</span>}
                </span>
                <Button text={t('Choose')} disabled={isBusy} onClick={() => choose(artist.id)} />
              </li>
            ))}
          </ul>
        </>
      )}

      {found && (
        <ul className="artist-lookup-list">
          {found.bio && (
            <li>
              <span className="artist-lookup-text">{found.bio}</span>
              {partButton('bio', t('Use this biography'))}
            </li>
          )}
          {found.photo && (
            <li>
              <span>
                <img className="artist-lookup-photo" src={found.photo.url} alt={t('Photo of {name}', { name })} referrerPolicy="no-referrer" />
                <span className="artist-credit">{found.photo.credit}</span>
              </span>
              {partButton('photo', t('Use this photo'))}
            </li>
          )}
          {found.links.length > 0 && (
            <li>
              <span>{found.links.map((link) => link.label).join(' · ')}</span>
              {partButton('links', t('Add these links'))}
            </li>
          )}
          {!found.bio && !found.photo && found.links.length === 0 && <li>{t('There is no more information about this artist.')}</li>}
        </ul>
      )}
    </section>
  );
}

export default ArtistLookup;
