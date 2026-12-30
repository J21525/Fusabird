import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Button from '../Atoms/generalbutton.jsx';
import Text from '../Atoms/generalText.jsx';
import ChangelogEntry from '../Molecules/ChangelogEntry.jsx';
import StatCard from '../Molecules/StatCard.jsx';
import { CLIENT_VERSION, CREDITS, REPOSITORY_URL } from '../../config/about.js';
import { getServerInfo } from '../../services/adminService.js';
import { getLatestVersion } from '../../services/releaseService.js';
import { compareVersions, parseChangelog } from '../../utils/changelog.js';
import '../Organisms/StatsView.css';
import '../Organisms/AdminPanels.css';

const loadChangelog = async () => parseChangelog((await import('../../../CHANGELOG.md?raw')).default);
const formatDate = (value, options) => new Date(value).toLocaleString('en', options);

// Which version is running, what changed in each one, and credits
function AboutPanel() {
  const { data: server, error, isPending } = useQuery({ queryKey: ['admin', 'about'], queryFn: getServerInfo, staleTime: 0 });
  const { data: versions = [] } = useQuery({ queryKey: ['changelog'], queryFn: loadChangelog, staleTime: Infinity });
  const [check, setCheck] = useState({ busy: false, latest: null, error: '' });

  const handleCheck = async () => {
    setCheck({ busy: true, latest: null, error: '' });
    try {
      setCheck({ busy: false, latest: await getLatestVersion(), error: '' });
    } catch (caught) {
      setCheck({ busy: false, latest: null, error: caught.message });
    }
  };

  if (isPending) return <Text text="Loading the version…" />;
  if (error && !server) return <Text text={error.message} />;

  const hasUpdate = check.latest !== null && compareVersions(check.latest, server.version) > 0;
  const [current, ...previous] = versions;

  return (
    <div className="admin-panel">
      <div className="stats-grid">
        <StatCard label="Fusabird version" value={server.version} />
        <StatCard label="Running since" value={formatDate(server.startedAt, { dateStyle: 'medium' })} hint={formatDate(server.startedAt, { timeStyle: 'short' })} />
        <StatCard label="System" value={server.processor} hint={server.system} />
      </div>

      {server.version !== CLIENT_VERSION && (
        <p className="admin-status is-error" role="alert">
          This page is from version {CLIENT_VERSION}. Reload it to use the version of the server.
        </p>
      )}

      <section className="stats-panel">
        <Text text="Updates" variant="song" />
        <p className="admin-text" aria-live="polite">
          {check.latest === null && 'Your browser asks GitHub for the latest version when you press the button. Nothing is checked on its own.'}
          {hasUpdate && `Version ${check.latest} is available. To install it, run this in the folder of your docker-compose.yml:`}
          {check.latest !== null && !hasUpdate && `You have the latest version (${check.latest}).`}
        </p>
        {hasUpdate && (
          <>
            <pre className="admin-code">docker compose pull && docker compose up -d</pre>
            <p className="admin-text">
              The file must say <code>image: ghcr.io/j21525/mixvault:{check.latest.split('.')[0]}</code>. With a full version number, such as <code>:{server.version}</code>, it stays on that version.
            </p>
          </>
        )}
        {check.error && <p className="admin-status is-error" role="alert">{check.error}</p>}
        <div className="admin-actions">
          <Button text={check.busy ? 'Checking…' : 'Check for updates'} icon="refresh" disabled={check.busy} onClick={handleCheck} />
        </div>
      </section>

      {current && (
        <section className="stats-panel">
          <Text text={`What's new in ${current.version}`} variant="song" />
          <ChangelogEntry entry={current} />
        </section>
      )}

      {previous.length > 0 && (
        <section className="stats-panel">
          <Text text="Previous versions" variant="song" />
          <div>
            {previous.map((entry) => (
              <details key={entry.version} className="changelog-version">
                <summary>
                  {entry.version} <span>{entry.date}</span>
                </summary>
                <ChangelogEntry entry={entry} />
              </details>
            ))}
          </div>
        </section>
      )}

      <section className="stats-panel">
        <Text text="Credits" variant="song" />
        <p className="admin-text">
          Fusabird, called MixVault until version 2.3, was created by{' '}
          <a href="https://github.com/J21525" target="_blank" rel="noreferrer">
            J21525
          </a>
          . It is free software with the MIT license, built with:
        </p>
        <ul className="admin-credits">
          {CREDITS.map(({ name, role }) => (
            <li key={name}>
              <span>{role}</span> {name}
            </li>
          ))}
        </ul>
        <p className="admin-text admin-links">
          <a href={REPOSITORY_URL} target="_blank" rel="noreferrer">Source code</a>
          <a href={`${REPOSITORY_URL}/releases`} target="_blank" rel="noreferrer">Releases</a>
          <a href={`${REPOSITORY_URL}/issues`} target="_blank" rel="noreferrer">Report a problem</a>
          <a href={`${REPOSITORY_URL}/blob/master/LICENSE`} target="_blank" rel="noreferrer">License</a>
        </p>
      </section>
    </div>
  );
}

export default AboutPanel;
