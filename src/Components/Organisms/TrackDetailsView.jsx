import Text from '../Atoms/generalText.jsx';
import { useRemoteData } from '../../hooks/useRemoteData.js';
import { getSongDetails } from '../../services/musicService.js';
import { buildDetailSections } from '../../utils/songDetails.js';
import { plural, t } from '../../i18n/index.js';
import '../Organisms/NowPlayingPanels.css';
import '../Organisms/TrackDetailsView.css';

// Every field the server stores for the track: tags, audio, file, statistics and identifiers.
function TrackDetailsView({ track }) {
  const { data: song, isLoading, error } = useRemoteData(getSongDetails, track.id);
  const sections = buildDetailSections(song);
  const totalFields = sections.reduce((total, section) => total + section.rows.length, 0);

  return (
    <div className="np-panel">
      <div className="np-panel-header">
        <div>
          <h3 className="np-panel-title">{t('Track details')}</h3>
          {song && <Text text={plural(totalFields, '{count} field stored on the server', '{count} fields stored on the server')} />}
        </div>
      </div>

      {isLoading && <Text text={t('Loading details...')} />}
      {error && !song && <Text text={t("The track details couldn't be loaded.")} />}

      {sections.map((section) => (
        <section key={section.title} className="np-card">
          <h4 className="np-card-title">{section.title}</h4>
          <dl className="track-details-list">
            {section.rows.map((row) => (
              <div key={row.key} className={`track-details-row${row.long ? ' long' : ''}`}>
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

export default TrackDetailsView;
