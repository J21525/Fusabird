import { useEffect, useId, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Button from '../Atoms/generalbutton.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import Select from '../Atoms/generalSelect.jsx';
import Text from '../Atoms/generalText.jsx';
import TextField from '../Atoms/generalTextField.jsx';
import Dialog from '../Molecules/Dialog.jsx';
import SegmentedControl from '../Molecules/SegmentedControl.jsx';
import { EMPTY_SMART, RULE_FIELDS, SMART_EXAMPLES, SMART_SORTS, newRule, toSmart } from '../../config/smartRules.js';
import { useRemoteData } from '../../hooks/useRemoteData.js';
import { getArtists, getGenres } from '../../services/musicService.js';
import { createPlaylist, previewSmartPlaylist, updatePlaylist } from '../../services/playlistService.js';
import { formatDuration } from '../../utils/formatTime.js';
import { localized, plural, t } from '../../i18n/index.js';
import './PlaylistDialogs.css';

const TYPING_MS = 350;
const MAX_RULES = 20;

const MATCH = localized(() => [
  { value: 'all', label: t('All of them') },
  { value: 'any', label: t('Any of them') },
]);
const LIMITS = localized(() => [
  { value: 'none', label: t('No limit') },
  { value: 'songs', label: t('Songs') },
  { value: 'minutes', label: t('Minutes') },
]);

function NumberInput({ label, unit, value, min = 0, onChange }) {
  return (
    <span className="rule-number">
      <input type="number" className="rule-input" inputMode="numeric" min={min} value={value} aria-label={label} onChange={(event) => onChange(event.target.value)} />
      {unit}
    </span>
  );
}

function Rule({ rule, genres, artistsId, canRemove, onChange, onRemove }) {
  const { label, value: kind, unit, min, ops } = RULE_FIELDS[rule.field];
  return (
    <li className="rule">
      <Select
        label={t('What to look at')}
        options={Object.entries(RULE_FIELDS).map(([value, field]) => ({ value, label: field.label }))}
        value={rule.field}
        onChange={(field) => onChange(newRule(field))}
      />
      <Select label={t('Condition')} options={ops} value={rule.op} onChange={(op) => onChange({ ...rule, op })} />
      {kind === 'genre' && (
        <Select
          label={label}
          options={[{ value: '', label: t('Choose a genre') }, ...genres.map(({ value }) => ({ value, label: value }))]}
          value={rule.value}
          onChange={(value) => onChange({ ...rule, value })}
        />
      )}
      {kind === 'text' && (
        <input
          type="text"
          className="rule-input"
          list={artistsId}
          maxLength={200}
          placeholder={t('Name')}
          aria-label={label}
          value={rule.value}
          onChange={(event) => onChange({ ...rule, value: event.target.value })}
        />
      )}
      {kind === 'number' && <NumberInput label={label} unit={unit} value={rule.value} min={min} onChange={(value) => onChange({ ...rule, value })} />}
      {canRemove && <IconButton icon="close" label={t('Remove this rule')} size={20} onClick={onRemove} />}
    </li>
  );
}

// What the rules choose now
function Preview({ smart }) {
  const [asked, setAsked] = useState(smart);
  const text = JSON.stringify(smart);
  useEffect(() => {
    const timer = setTimeout(() => setAsked(JSON.parse(text)), TYPING_MS);
    return () => clearTimeout(timer);
  }, [text]);
  const { data, error } = useQuery({
    queryKey: ['smart-preview', asked],
    queryFn: () => previewSmartPlaylist(asked),
    enabled: asked !== null,
    placeholderData: keepPreviousData,
    staleTime: 0,
    gcTime: 0,
  });

  let summary = '';
  if (!smart) summary = t('Complete the rules to see the songs.');
  else if (error) summary = error.message;
  else if (data?.count === 0) summary = t('No song follows these rules now. They will appear when there are.');
  else if (data) summary = `${plural(data.count, '{count} song', '{count} songs')} • ${formatDuration(data.duration)}`;

  return (
    <section className="playlist-form">
      <Text text={t('Songs it has now')} variant="song" />
      <p className="rule-summary" role="status">{summary}</p>
      {smart && !error && data?.count > 0 && (
        <ul className="rule-preview">
          {data.songs.map((song) => (
            <li key={song.id}>
              {song.title} <span>{song.artist}</span>
            </li>
          ))}
          {data.count > data.songs.length && <li>{plural(data.count - data.songs.length, 'and {count} more', 'and {count} more')}</li>}
        </ul>
      )}
    </section>
  );
}

// Creates a smart playlist, or changes the rules of one.
// playlist: only to change it. onSaved(playlist): closes the window, or opens another page in its place
function SmartPlaylistEditor({ playlist, onSaved, onClose }) {
  const artistsId = useId();
  const { data: genres } = useRemoteData(getGenres, null);
  const { data: artists } = useRemoteData(getArtists, null);
  const [name, setName] = useState('');
  const [draft, setDraft] = useState(() => {
    const smart = playlist?.smart ?? EMPTY_SMART;
    return { ...smart, rules: smart.rules.map((rule, key) => ({ ...rule, value: rule.value ?? '', key })) };
  });
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const change = (changes) => setDraft((current) => ({ ...current, ...changes }));
  const setRules = (rules) => change({ rules });
  const nextKey = Math.max(...draft.rules.map((rule) => rule.key)) + 1;
  const smart = toSmart(draft);
  const limit = draft.minutes !== null ? 'minutes' : draft.songs !== null ? 'songs' : 'none';
  const limitValue = draft.minutes ?? draft.songs ?? '';
  const isLimitReady = limit === 'none' || Number(limitValue) >= 1;
  const ready = smart && isLimitReady
    ? { ...smart, songs: limit === 'songs' ? Number(limitValue) : null, minutes: limit === 'minutes' ? Number(limitValue) : null }
    : null;

  const save = async () => {
    setIsBusy(true);
    setError('');
    try {
      const saved = playlist ? await updatePlaylist(playlist.id, { smart: ready }) : await createPlaylist(name.trim(), [], ready);
      onSaved(saved);
    } catch (caught) {
      setError(caught.message);
      setIsBusy(false);
    }
  };

  const applyExample = (example) => {
    setName(example.name);
    setDraft({ ...example.smart, rules: example.smart.rules.map((rule, index) => ({ ...rule, key: nextKey + index })) });
  };

  return (
    <Dialog
      title={playlist ? t('Rules of “{name}”', { name: playlist.name }) : t('New smart playlist')}
      onClose={onClose}
      footer={
        <>
          {error && <p className="dialog-error" role="alert">{error}</p>}
          <Button text={t('Cancel')} onClick={onClose} />
          <Button text={playlist ? t('Save') : t('Create')} variant="primary" disabled={isBusy || !ready || (!playlist && !name.trim())} onClick={save} />
        </>
      }
    >
      {!playlist && (
        <>
          <Text text={t('It fills itself with the songs that follow its rules, and changes on its own.')} />
          <section className="playlist-form">
            <Text text={t('Start from an example')} variant="song" />
            <div className="rule-examples">
              {SMART_EXAMPLES.map((example) => (
                <Button key={example.name} text={example.name} onClick={() => applyExample(example)} />
              ))}
            </div>
          </section>
          <div className="playlist-form">
            <TextField id="smart-name" label={t('Name')} value={name} onChange={setName} maxLength={200} autoComplete="off" />
          </div>
        </>
      )}

      <section className="playlist-form">
        <Text text={t('Rules')} variant="song" />
        {draft.rules.length > 1 && <SegmentedControl label={t('Rules a song must follow')} options={MATCH} value={draft.match} onChange={(match) => change({ match })} />}
        <ul className="rule-list">
          {draft.rules.map((rule) => (
            <Rule
              key={rule.key}
              rule={rule}
              genres={genres ?? []}
              artistsId={artistsId}
              canRemove={draft.rules.length > 1}
              onChange={(next) => setRules(draft.rules.map((item) => (item.key === rule.key ? { ...next, key: rule.key } : item)))}
              onRemove={() => setRules(draft.rules.filter((item) => item.key !== rule.key))}
            />
          ))}
        </ul>
        <datalist id={artistsId}>
          {(artists ?? []).map((artist) => (
            <option key={artist.id} value={artist.name} />
          ))}
        </datalist>
        <Button text={t('Add a rule')} icon="plus" disabled={draft.rules.length >= MAX_RULES} onClick={() => setRules([...draft.rules, { ...newRule(), key: nextKey }])} />
      </section>

      <section className="playlist-form">
        <Text text={t('Order and limit')} variant="song" />
        <div className="rule">
          <Select label={t('Sort by')} options={SMART_SORTS} value={draft.sort} onChange={(sort) => change({ sort })} />
          {draft.sort !== 'random' && (
            <IconButton
              icon={draft.descending ? 'sort-down' : 'sort-up'}
              label={draft.descending ? t('Descending') : t('Ascending')}
              onClick={() => change({ descending: !draft.descending })}
            />
          )}
        </div>
        <div className="rule">
          <Select
            label={t('Limit')}
            options={LIMITS}
            value={limit}
            onChange={(kind) => change({ songs: kind === 'songs' ? 50 : null, minutes: kind === 'minutes' ? 60 : null })}
          />
          {limit !== 'none' && <NumberInput label={t('Limit')} min={1} value={limitValue} onChange={(value) => change({ [limit]: value })} />}
        </div>
      </section>

      <Preview smart={ready} />
    </Dialog>
  );
}

export default SmartPlaylistEditor;
