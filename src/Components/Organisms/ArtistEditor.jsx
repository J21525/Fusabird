import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Button from '../Atoms/generalbutton.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import Text from '../Atoms/generalText.jsx';
import TextField from '../Atoms/generalTextField.jsx';
import Dialog from '../Molecules/Dialog.jsx';
import ArtistLookup from './ArtistLookup.jsx';
import { deleteArtistImage, getArtistOptions, saveArtistImage, updateArtist } from '../../services/adminService.js';
import { downloadPhoto } from '../../services/artistLookup.js';
import { getCoverArtUrl } from '../../services/subsonicClient.js';
import { imageFileToBlob } from '../../utils/profileStorage.js';
import { localized, t } from '../../i18n/index.js';
import './PlaylistDialogs.css';
import './ArtistEditor.css';

// WebP keeps the transparency of a logo
const IMAGES = localized(() => [
  { kind: 'photo', label: t('Photo'), side: 1000 },
  { kind: 'banner', label: t('Banner'), side: 1920 },
  { kind: 'logo', label: t('Logo'), side: 1000, type: 'image/webp' },
]);
const GALLERY_SIDE = 1600;
const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif';
const MAX_LINKS = 20;
const ADDRESS_START = 'https://';

function FileButton({ text, multiple, onFiles }) {
  return (
    <label className="btn-secondary playlist-file">
      {text}
      <input
        type="file"
        accept={ACCEPT}
        multiple={multiple}
        onChange={(event) => {
          const files = [...event.target.files];
          event.target.value = ''; // the same file can be chosen again
          if (files.length > 0) onFiles(files);
        }}
      />
    </label>
  );
}

function TextArea({ id, label, value, onChange, rows, maxLength, hint }) {
  return (
    <div className="text-field">
      <label htmlFor={id} className="text-field-label">{label}</label>
      <div className="text-field-control">
        <textarea
          id={id}
          className="text-field-input"
          rows={rows}
          maxLength={maxLength}
          value={value}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
      {hint && <p id={`${id}-hint`} className="artist-credit">{hint}</p>}
    </div>
  );
}

// Everything administrators can change of an artist. Nothing is sent until Save.
// profile: from getArtistProfile(). onSaved(hasNewNames)
function ArtistEditor({ artist, profile, onSaved, onClose }) {
  const [texts, setTexts] = useState({
    bio: profile.bio,
    bioSource: profile.bioSource,
    bioCredit: profile.bioCredit,
    musicBrainzId: profile.musicBrainzId,
  });
  const [links, setLinks] = useState(() => profile.links.map((link, key) => ({ ...link, key })));
  const [aliases, setAliases] = useState(profile.aliases.join('\n'));
  // New images by kind: { blob, url, credit }, or null to remove the saved one
  const [images, setImages] = useState({});
  const [photos, setPhotos] = useState([]); // new ones of the gallery
  const [removed, setRemoved] = useState([]); // ids of saved photos
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const { data: options } = useQuery({ queryKey: ['admin', 'artists'], queryFn: getArtistOptions, staleTime: 0 });

  const urls = useRef([]);
  useEffect(() => {
    const list = urls.current;
    return () => list.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  const nextKey = useRef(profile.links.length);

  const setText = (name) => (value) => setTexts((current) => ({ ...current, [name]: value }));
  const changeLink = (key, changes) => setLinks((current) => current.map((link) => (link.key === key ? { ...link, ...changes } : link)));
  const addLinks = (added) => {
    const fresh = added.map((link) => {
      nextKey.current += 1;
      return { ...link, key: nextKey.current };
    });
    setLinks((current) => [...current, ...fresh.filter(({ url }) => !url || !current.some((link) => link.url === url))].slice(0, MAX_LINKS));
  };

  const prepare = async (file, { side, type }, credit = '') => {
    const blob = await imageFileToBlob(file, side, type);
    const url = URL.createObjectURL(blob);
    urls.current.push(url);
    return { blob, url, credit };
  };
  const chooseImage = async (image, file, credit) => {
    const prepared = await prepare(file, image, credit);
    setImages((current) => ({ ...current, [image.kind]: prepared }));
  };
  const addPhotos = async (files) => {
    for (const file of files) {
      const prepared = await prepare(file, { side: GALLERY_SIDE });
      setPhotos((current) => [...current, prepared]);
    }
  };
  const tryTo = async (task) => {
    setError('');
    try {
      await task();
    } catch (caught) {
      setError(caught.message);
    }
  };

  const applyFound = async (part, found) => {
    if (part === 'bio') setTexts((current) => ({ ...current, bio: found.bio.slice(0, 10_000), bioSource: found.bioSource, bioCredit: found.bioCredit }));
    if (part === 'links') addLinks(found.links);
    if (part === 'photo') await chooseImage(IMAGES[0], await downloadPhoto(found.photo.url), found.photo.credit);
  };

  const save = async (event) => {
    event.preventDefault();
    const names = aliases.split('\n').map((name) => name.trim()).filter(Boolean);
    const hasNewNames = names.join('\n') !== profile.aliases.join('\n');
    const changes = { ...texts, links: links.filter(({ label, url }) => label.trim() || url.trim()).map(({ label, url }) => ({ label, url })) };
    if (hasNewNames) changes.aliases = names;
    setIsBusy(true);
    setError('');
    try {
      await updateArtist(artist.id, changes);
      for (const [kind, image] of Object.entries(images)) {
        if (image) await saveArtistImage(artist.id, kind, image.blob, image.credit);
        else await deleteArtistImage(profile[kind].id);
      }
      for (const id of removed) await deleteArtistImage(id);
      // One at a time, so they keep their order. The ones already sent aren't sent again if another fails
      for (const photo of photos) {
        await saveArtistImage(artist.id, 'gallery', photo.blob, photo.credit);
        setPhotos((current) => current.filter((item) => item !== photo));
      }
      onSaved(hasNewNames);
      onClose();
    } catch (caught) {
      setError(caught.message);
      setIsBusy(false);
    }
  };

  const savedPhotos = profile.gallery.filter((photo) => !removed.includes(photo.id) || photo.id === null);

  return (
    <Dialog
      title={t('Edit artist')}
      onClose={onClose}
      footer={
        <>
          {error && <p className="dialog-error" role="alert">{error}</p>}
          <Button text={t('Cancel')} onClick={onClose} />
          <Button text={t('Save')} variant="primary" disabled={isBusy} onClick={save} />
        </>
      }
    >
      <section className="playlist-form">
        <Text text={t('Images')} variant="song" />
        <ul className="artist-images">
          {IMAGES.map((image) => {
            const { kind, label } = image;
            const saved = images[kind] === null ? null : profile[kind];
            const url = images[kind]?.url ?? (saved ? getCoverArtUrl(saved.cover, 300) : null);
            const canRemove = images[kind] || saved?.id;
            return (
              <li key={kind}>
                <span className={`artist-image is-${kind}`}>{url && <img src={url} alt="" />}</span>
                <span className="artist-image-name">
                  {label}
                  {!images[kind] && saved && saved.id === null && <span className="artist-credit">{t('From the music folder')}</span>}
                </span>
                {canRemove && (
                  <IconButton
                    icon="trash"
                    label={t('Remove {name}', { name: label })}
                    onClick={() =>
                      setImages((current) => {
                        const next = { ...current };
                        // First the one just chosen, and then the saved one
                        if (next[kind]) delete next[kind];
                        else next[kind] = null;
                        return next;
                      })
                    }
                  />
                )}
                <FileButton text={t('Choose image')} onFiles={([file]) => tryTo(() => chooseImage(image, file))} />
              </li>
            );
          })}
        </ul>

        <Text text={t('Photos')} variant="song" />
        {savedPhotos.length + photos.length > 0 && (
          <ul className="artist-photos">
            {savedPhotos.map((photo) => (
              <li key={photo.cover}>
                <img src={getCoverArtUrl(photo.cover, 300)} alt="" />
                {photo.id !== null && <IconButton icon="close" label={t('Remove photo')} size={18} onClick={() => setRemoved((current) => [...current, photo.id])} />}
              </li>
            ))}
            {photos.map((photo) => (
              <li key={photo.url}>
                <img src={photo.url} alt="" />
                <IconButton icon="close" label={t('Remove photo')} size={18} onClick={() => setPhotos((current) => current.filter((item) => item !== photo))} />
              </li>
            ))}
          </ul>
        )}
        <FileButton text={t('Add photos')} multiple onFiles={(files) => tryTo(() => addPhotos(files))} />
      </section>

      {options?.lookup && (
        <ArtistLookup name={artist.name} onFound={(found) => setText('musicBrainzId')(found.musicBrainzId)} onUse={applyFound} />
      )}

      <form className="playlist-form" onSubmit={save}>
        <TextArea id="artist-bio" label={t('Biography')} rows={6} maxLength={10000} value={texts.bio} onChange={setText('bio')} />
        <TextField id="artist-credit" label={t('Author or license of the biography (optional)')} value={texts.bioCredit} onChange={setText('bioCredit')} maxLength={300} autoComplete="off" />
        <TextField id="artist-source" label={t('Address of its page (optional)')} type="url" value={texts.bioSource} onChange={setText('bioSource')} maxLength={2000} autoComplete="off" />

        <Text text={t('Links')} variant="song" />
        {links.length > 0 && (
          <ul className="artist-links">
            {links.map(({ key, label, url }) => (
              <li key={key}>
                <input className="rule-input" aria-label={t('Name of the link')} placeholder={t('Name')} maxLength={60} value={label} onChange={(event) => changeLink(key, { label: event.target.value })} />
                <input className="rule-input" aria-label={t('Address of the link')} placeholder={ADDRESS_START} type="url" maxLength={2000} value={url} onChange={(event) => changeLink(key, { url: event.target.value })} />
                <IconButton icon="close" label={t('Remove link')} onClick={() => setLinks((current) => current.filter((link) => link.key !== key))} />
              </li>
            ))}
          </ul>
        )}
        <Button text={t('Add link')} icon="plus" disabled={links.length >= MAX_LINKS} onClick={() => addLinks([{ label: '', url: '' }])} />

        <TextArea
          id="artist-aliases"
          label={t('Other names')}
          rows={3}
          value={aliases}
          onChange={setAliases}
          hint={t('One per line. If another artist of the library has one of these names, their music moves to this page. Remove the name to separate them again.')}
        />
        <TextField id="artist-musicbrainz" label={t('MusicBrainz ID (optional)')} value={texts.musicBrainzId} onChange={setText('musicBrainzId')} maxLength={36} autoComplete="off" />
      </form>
    </Dialog>
  );
}

export default ArtistEditor;
