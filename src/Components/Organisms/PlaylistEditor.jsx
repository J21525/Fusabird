import { useEffect, useRef, useState } from 'react';
import Button from '../Atoms/generalbutton.jsx';
import Select from '../Atoms/generalSelect.jsx';
import Text from '../Atoms/generalText.jsx';
import TextField from '../Atoms/generalTextField.jsx';
import ColorPicker from '../Molecules/ColorPicker.jsx';
import Dialog from '../Molecules/Dialog.jsx';
import SegmentedControl from '../Molecules/SegmentedControl.jsx';
import { savePlaylistCover, updatePlaylist } from '../../services/playlistService.js';
import { imageFileToBlob } from '../../utils/profileStorage.js';
import { localized, t } from '../../i18n/index.js';
import './PlaylistDialogs.css';

const COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'];
const COVER_SIDE = 1000;

const COVERS = localized(() => [
  { value: 'one', label: t('1 cover') },
  { value: 'auto', label: t('4 covers') },
  { value: 'nine', label: t('9 covers') },
  { value: 'color', label: t('Color') },
  { value: 'image', label: t('Own image') },
]);

const PRIVACY = localized(() => ({
  private: { label: t('Private'), hint: t('Only you can see it.') },
  shared: { label: t('Shared'), hint: t('Only you and the people you choose can see it.') },
  public: { label: t('Public'), hint: t('Everyone with an account in this server can listen to it. You choose who can add songs.') },
}));

const kindOf = (cover) => (cover.startsWith('#') ? 'color' : cover === 'four' ? 'auto' : cover);

function People({ people, members, isPublic, isSmart, onChange }) {
  if (people.length === 0) return <Text text={t('There is nobody else in this server yet.')} />;
  const options = [
    { value: 'none', label: isPublic ? t('Can listen') : t('No access') },
    ...(isPublic ? [] : [{ value: 'listen', label: t('Can listen') }]),
    ...(isSmart ? [] : [{ value: 'add', label: t('Can add songs') }]),
  ];
  return (
    <ul className="playlist-people">
      {people.map((person) => {
        const access = members.get(person.id);
        const name = person.alias || person.username;
        return (
          <li key={person.id}>
            <span className="playlist-person">
              {name}
              {person.alias && <span className="playlist-person-login">{person.username}</span>}
            </span>
            <Select
              label={t('What {name} can do', { name })}
              options={options}
              value={access === undefined || (isPublic && !access) ? 'none' : access ? 'add' : 'listen'}
              onChange={(value) => {
                const next = new Map(members);
                if (value === 'none') next.delete(person.id);
                else next.set(person.id, value === 'add');
                onChange(next);
              }}
            />
          </li>
        );
      })}
    </ul>
  );
}

// Name, description, cover and who can see a playlist. Only for its owner.
// options: from getPlaylistOptions()
function PlaylistEditor({ playlist, options, onSaved, onClose }) {
  const [name, setName] = useState(playlist.name);
  const [comment, setComment] = useState(playlist.comment ?? '');
  const [cover, setCover] = useState(playlist.cover);
  const [image, setImage] = useState(null); // { blob, url }
  const urlRef = useRef(null);
  const [visibility, setVisibility] = useState(playlist.visibility);
  const [members, setMembers] = useState(() => new Map(playlist.members.map(({ id, canAdd }) => [id, canAdd])));
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const { sharePlaylists, publishPlaylists } = options.permissions;
  const canChoose = { private: true, shared: sharePlaylists, public: publishPlaylists };
  const privacy = Object.entries(PRIVACY)
    .filter(([value]) => canChoose[value] || value === playlist.visibility)
    .map(([value, { label }]) => ({ value, label }));
  const kind = kindOf(cover);

  useEffect(() => () => URL.revokeObjectURL(urlRef.current), []);

  const chooseFile = async (event) => {
    const file = event.target.files[0];
    event.target.value = ''; // the same file can be chosen again
    if (!file) return;
    try {
      const blob = await imageFileToBlob(file, COVER_SIDE);
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = URL.createObjectURL(blob);
      setImage({ blob, url: urlRef.current });
      setError('');
    } catch (caught) {
      setError(caught.message);
    }
  };

  const save = async (event) => {
    event.preventDefault();
    if (kind === 'image' && playlist.cover !== 'image' && !image) {
      setError(t('Choose an image, or another kind of cover.'));
      return;
    }
    if (visibility === 'shared' && sharePlaylists && members.size === 0) {
      setError(t('Choose at least one person, or make it private.'));
      return;
    }
    const changes = { name, comment };
    if (kind !== 'image' && cover !== playlist.cover) changes.cover = cover;
    if (visibility !== playlist.visibility || sharePlaylists) changes.visibility = visibility;
    if (sharePlaylists) changes.members = [...members].map(([id, canAdd]) => ({ id, canAdd }));
    setIsBusy(true);
    setError('');
    try {
      await updatePlaylist(playlist.id, changes);
      if (kind === 'image' && image) await savePlaylistCover(playlist.id, image.blob);
      onSaved();
      onClose();
    } catch (caught) {
      setError(caught.message);
      setIsBusy(false);
    }
  };

  return (
    <Dialog
      title={t('Edit playlist')}
      onClose={onClose}
      footer={
        <>
          {error && <p className="dialog-error" role="alert">{error}</p>}
          <Button text={t('Cancel')} onClick={onClose} />
          <Button text={t('Save')} variant="primary" disabled={isBusy || !name.trim()} onClick={save} />
        </>
      }
    >
      <form className="playlist-form" onSubmit={save}>
        <TextField id="playlist-name" label={t('Name')} value={name} onChange={setName} maxLength={200} autoComplete="off" />
        <div className="text-field">
          <label htmlFor="playlist-comment" className="text-field-label">{t('Description')}</label>
          <div className="text-field-control">
            <textarea id="playlist-comment" className="text-field-input" rows={3} maxLength={1000} value={comment} onChange={(event) => setComment(event.target.value)} />
          </div>
        </div>
      </form>

      <section className="playlist-form">
        <Text text={t('Cover')} variant="song" />
        <SegmentedControl
          label={t('Cover')}
          options={COVERS}
          value={kind}
          onChange={(value) => setCover(value === 'color' ? COLORS[4] : value)}
        />
        {kind === 'color' && <ColorPicker value={cover} presets={COLORS} themeLabel={t('Album covers')} onChange={(value) => setCover(value === 'theme' ? 'auto' : value)} />}
        {kind === 'image' && (
          <div className="playlist-image">
            {image && <img className="playlist-image-preview" src={image.url} alt={t('Chosen image')} />}
            <label className="btn-secondary playlist-file">
              {t('Choose image')}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={chooseFile} />
            </label>
          </div>
        )}
      </section>

      <section className="playlist-form">
        <Text text={t('Who can see it')} variant="song" />
        <SegmentedControl label={t('Who can see it')} options={privacy} value={visibility} onChange={setVisibility} />
        <Text text={playlist.isSmart && visibility === 'public' ? t('Everyone with an account in this server can listen to it.') : PRIVACY[visibility].hint} />
        {playlist.isSmart && visibility !== 'private' && <Text text={t('They hear the songs chosen with your plays and favorites.')} />}
        {visibility !== 'private' && sharePlaylists && !(playlist.isSmart && visibility === 'public') && (
          <People people={options.people} members={members} isPublic={visibility === 'public'} isSmart={playlist.isSmart} onChange={setMembers} />
        )}
      </section>
    </Dialog>
  );
}

export default PlaylistEditor;
