import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Button from '../Components/Atoms/generalbutton.jsx';
import CoverImage from '../Components/Atoms/generalImage.jsx';
import Text from '../Components/Atoms/generalText.jsx';
import DetailHeader from '../Components/Molecules/DetailHeader.jsx';
import PlaylistMenu from '../Components/Molecules/PlaylistMenu.jsx';
import PlaybackActions from '../Components/Molecules/PlaybackActions.jsx';
import EmptyState from '../Components/Molecules/EmptyState.jsx';
import LoadingView from '../Components/Molecules/LoadingView.jsx';
import PlaylistEditor from '../Components/Organisms/PlaylistEditor.jsx';
import PlaylistOrder from '../Components/Organisms/PlaylistOrder.jsx';
import PlaylistSuggestions from '../Components/Organisms/PlaylistSuggestions.jsx';
import SmartPlaylistEditor from '../Components/Organisms/SmartPlaylistEditor.jsx';
import SongPicker from '../Components/Organisms/SongPicker.jsx';
import TrackList from '../Components/Organisms/TrackList.jsx';
import { recordPlaylistPlay } from '../utils/listeningHistory.js';
import { useRemoteData } from '../hooks/useRemoteData.js';
import { useLibrary } from '../hooks/useLibrary.js';
import { useSongList } from '../hooks/useSongList.js';
import {
  createPlaylist,
  getPlaylistDetails,
  getPlaylistOptions,
  insertSongInPlaylist,
  removeSongFromPlaylist,
  savePlaylistOrder,
} from '../services/playlistService.js';
import { getCoverArtUrl } from '../services/subsonicClient.js';
import { showNotice } from '../utils/notices.js';
import { formatDuration } from '../utils/formatTime.js';
import { localized, plural, t } from '../i18n/index.js';

// The key combines the id and the playlists version, so it refetches after every change
const fetchPlaylist = (key) => getPlaylistDetails(key.split('|')[0]);

// While a change arrives, the same playlist stays on screen
const REFRESH = {
  staleTime: 0,
  placeholderData: (previous, query) => previous && query?.queryKey[1].split('|')[0] === previous.id ? previous : undefined,
};

const PLAYLIST_SORTS = localized(() => ({
  addedHere: { label: t('Date added to the playlist'), type: 'number', getValue: (entry) => entry.song.addedAt ?? 0 },
}));

const PRIVACY = localized(() => ({ private: t('Private playlist'), shared: t('Shared playlist'), public: t('Public playlist') }));

const VISIBILITY = localized(() => ({ private: t('Private'), shared: t('Shared'), public: t('Public') }));

function PlaylistPage() {
  const { playlistId } = useParams();
  const { playlistsVersion, notifyPlaylistsChanged } = useLibrary();
  const { data: playlist, isLoading, error } = useRemoteData(fetchPlaylist, `${playlistId}|${playlistsVersion}`, REFRESH);
  const { data: options } = useRemoteData(getPlaylistOptions, null, { staleTime: 0 });
  const [openDialog, setOpenDialog] = useState(null); // 'edit', 'songs', 'order' or 'rules'
  const navigate = useNavigate();
  const { toTracks, listPropsFor, playAll } = useSongList();
  const [actionError, setActionError] = useState('');

  const songs = playlist?.entry ?? [];

  if (isLoading) return <LoadingView shape="detail" label={t('Loading the playlist')} />;
  if (error || !playlist) return <EmptyState message={t("The playlist couldn't be loaded.")} mood="offline" />;

  const handleRemoveSong = async (song, index) => {
    try {
      await removeSongFromPlaylist(playlistId, index, song.id);
      notifyPlaylistsChanged();
      const putBack = async () => {
        try {
          await insertSongInPlaylist(playlistId, song.id, index);
          notifyPlaylistsChanged();
        } catch (err) {
          console.error(err);
          showNotice(t("“{song}” couldn't be put back in “{playlist}”. Add it again from its song list.", { song: song.title, playlist: playlist.name }));
        }
      };
      showNotice(t('“{song}” left “{playlist}”.', { song: song.title, playlist: playlist.name }), { onUndo: putBack });
    } catch (err) {
      setActionError(err.message);
      notifyPlaylistsChanged();
    }
  };

  const keepOrder = async (ordered) => {
    try {
      await savePlaylistOrder(playlistId, ordered.map((song) => song.id));
      showNotice(t('The new order was saved.'));
    } catch (err) {
      showNotice(err.message);
    }
    notifyPlaylistsChanged();
  };

  const saveAsNormal = async () => {
    try {
      const copy = await createPlaylist(t('{name} (copy)', { name: playlist.name.slice(0, 180) }), songs.map((song) => song.id));
      notifyPlaylistsChanged();
      navigate(`/playlist/${copy.id}`);
      showNotice(t('Saved as “{name}”. This one no longer changes on its own.', { name: copy.name }));
    } catch (err) {
      showNotice(err.message);
    }
  };

  const showsPeople = playlist.isCollaborative || songs.some((song) => song.addedBy && song.addedBy !== songs[0].addedBy);
  const closeDialog = () => setOpenDialog(null);

  return (
    <section>
      <DetailHeader
        image={
          <CoverImage
            image={getCoverArtUrl(playlist.coverArt ?? `pl-${playlist.id}`, 500)}
            alt={playlist.name}
            variant="large"
            onClick={() => {
              recordPlaylistPlay(playlist);
              playAll(songs);
            }}
          />
        }
        label={playlist.isSmart ? `${t('Smart playlist')} • ${VISIBILITY[playlist.visibility]}` : PRIVACY[playlist.visibility]}
        title={playlist.name}
        meta={
          <>
          {playlist.comment && <p className="playlist-comment">{playlist.comment}</p>}
          <Text
            text={`${playlist.isOwner ? '' : `${t('By {name}', { name: playlist.owner })} • `}${plural(songs.length, '{count} song', '{count} songs')}${playlist.duration ? ` • ${formatDuration(playlist.duration)}` : ''}`}
          />
          </>
        }
      >
        <PlaybackActions tracks={toTracks(songs)} hasMenu />
        {playlist.canAdd && options && <Button text={t('Add songs')} icon="playlist-add" onClick={() => setOpenDialog('songs')} />}
        {playlist.isOwner && options && <Button text={t('Edit')} icon="edit" onClick={() => setOpenDialog('edit')} />}
        {playlist.isOwner && playlist.isSmart && <Button text={t('Rules')} icon="tune" onClick={() => setOpenDialog('rules')} />}
        {playlist.isSmart && songs.length > 0 && options?.permissions.createPlaylists && <Button text={t('Save as normal playlist')} icon="playlist" onClick={saveAsNormal} />}
        {playlist.isOwner && !playlist.isSmart && songs.length > 1 && <Button text={t('Change order')} icon="grip" onClick={() => setOpenDialog('order')} />}
        <div className="album-options">
          <PlaylistMenu playlist={playlist} />
        </div>
      </DetailHeader>

      {actionError && <EmptyState message={actionError} />}

      <TrackList
        songs={songs}
        lead="cover"
        showAlbum
        onRemove={playlist.canAdd ? handleRemoveSong : undefined}
        canRemove={(song) => song.canRemove}
        noteOf={(song) => (showsPeople && song.addedBy ? t('Added by {name}', { name: song.addedBy }) : undefined)}
        extraSorts={playlist.isSmart ? undefined : PLAYLIST_SORTS}
        onKeepOrder={playlist.isOwner && !playlist.isSmart ? keepOrder : undefined}
        emptyMessage={playlist.isSmart ? t('No song follows the rules of this playlist now. They will appear when there are.') : playlist.canAdd ? t('This playlist is empty. Use “Add songs”, or “Add to playlist” in the options of any song.') : t('This playlist is empty.')}
        {...listPropsFor(songs)}
      />

      {playlist.canAdd && songs.length > 0 && <PlaylistSuggestions key={playlistId} playlistId={playlistId} onAdded={notifyPlaylistsChanged} />}

      {openDialog === 'rules' && <SmartPlaylistEditor playlist={playlist} onSaved={() => { closeDialog(); notifyPlaylistsChanged(); }} onClose={closeDialog} />}
      {openDialog === 'edit' && <PlaylistEditor playlist={playlist} options={options} onSaved={notifyPlaylistsChanged} onClose={closeDialog} />}
      {openDialog === 'order' && <PlaylistOrder playlist={playlist} onSaved={notifyPlaylistsChanged} onClose={closeDialog} />}
      {openDialog === 'songs' && <SongPicker playlist={playlist} decades={options.decades} onAdded={notifyPlaylistsChanged} onClose={closeDialog} />}
    </section>
  );
}

export default PlaylistPage;
