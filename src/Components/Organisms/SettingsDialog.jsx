import { useEffect, useRef, useState } from 'react';
import EmptyState from '../Molecules/EmptyState.jsx';
import Button from '../Atoms/generalbutton.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import SectionLayout from '../Molecules/SectionLayout.jsx';
import SettingsSection from './SettingsSection.jsx';
import { DEFAULT_SETTINGS } from '../../config/settingsOptions.js';
import { SETTINGS_GROUPS, SETTINGS_SECTIONS } from '../../config/settingsSections.js';
import { SettingSearchContext } from '../../context/SettingSearchContext.js';
import { useSettings } from '../../hooks/useSettings.js';
import { useDialogFocus } from '../../hooks/useDialogFocus.js';
import { useUi } from '../../hooks/useUi.js';
import { t } from '../../i18n/index.js';
import '../Organisms/SettingsDialog.css';

const pick = (settings, keys) => Object.fromEntries(keys.map((key) => [key, settings[key]]));

// Every option that matches, under the name of its section
function SettingsResults({ query }) {
  return (
    <div className="settings-results">
      {SETTINGS_SECTIONS.map(({ value, label }) => (
        <section key={value} className="settings-result">
          <h2 className="settings-result-title">{label}</h2>
          <SettingSearchContext.Provider value={{ query, path: label }}>
            <SettingsSection section={value} />
          </SettingSearchContext.Provider>
        </section>
      ))}
      <div className="settings-empty">
        <EmptyState message={t('No setting has “{query}” in its name or description. Try another word.', { query })} mood="searching" isSmall />
      </div>
    </div>
  );
}

// Puts back the original options of a section, and lets the user undo it
function RestoreSection({ section }) {
  const { settings, updateSettings } = useSettings();
  const [previous, setPrevious] = useState(null);
  const { keys, label } = section;
  if (!keys) return null;

  const originals = pick(DEFAULT_SETTINGS, keys);
  const isOriginal = JSON.stringify(pick(settings, keys)) === JSON.stringify(originals);
  const canUndo = previous !== null && isOriginal;

  const restore = () => {
    setPrevious(pick(settings, keys));
    updateSettings(originals);
  };
  const undo = () => {
    updateSettings(previous);
    setPrevious(null);
  };

  return (
    <div className="dialog-restore">
      {/* The same button in both cases, so the keyboard stays on it */}
      <Button
        text={canUndo ? t('Undo') : t('Restore this section')}
        variant="secondary"
        disabled={isOriginal && !canUndo}
        onClick={canUndo ? undo : restore}
      />
      <span role="status">{canUndo ? t('{section} has its original options.', { section: label }) : ''}</span>
    </div>
  );
}

// Changes apply immediately and are saved for the account.
function OpenSettings({ sectionId, onSection, onClose }) {
  const [search, setSearch] = useState('');
  const dialogRef = useRef(null);
  const searchRef = useRef(null);
  useDialogFocus(dialogRef);
  const query = search.trim();
  const section = SETTINGS_SECTIONS.find((item) => item.value === sectionId);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (search) setSearch('');
      else onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [search, onClose]);

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        className="dialog settings-dialog"
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="dialog-header">
          <h2 id="settings-title" className="title-section">
            {t('Settings')}
          </h2>
          <div className="settings-search">
            <Icon name="search" size={18} />
            <input
              ref={searchRef}
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('Search settings')}
              aria-label={t('Search settings')}
              autoComplete="off"
            />
            {search && (
              <IconButton
                icon="close"
                label={t('Clear search')}
                size={18}
                onClick={() => {
                  setSearch('');
                  searchRef.current.focus();
                }}
              />
            )}
          </div>
          <IconButton icon="close" label={t('Close settings')} onClick={onClose} />
        </div>

        <div className="dialog-body">
          {query ? (
            <SettingsResults query={query} />
          ) : (
            <SectionLayout page="settings" label={t('Settings sections')} groups={SETTINGS_GROUPS} value={sectionId} onChange={onSection}>
              <SettingsSection section={sectionId} />
            </SectionLayout>
          )}
        </div>

        <div className="dialog-footer">
          {!query && <RestoreSection key={sectionId} section={section} />}
          <Button text={t('Done')} variant="primary" onClick={onClose} />
        </div>
      </div>
    </div>
  );
}

function SettingsDialog() {
  const { isSettingsOpen, closeSettings } = useUi();
  const [sectionId, setSectionId] = useState('account'); // it opens where it was closed
  if (!isSettingsOpen) return null;
  return <OpenSettings sectionId={sectionId} onSection={setSectionId} onClose={closeSettings} />;
}

export default SettingsDialog;
