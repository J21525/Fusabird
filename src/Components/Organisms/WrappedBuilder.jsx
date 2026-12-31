import { lazy, Suspense, useState } from 'react';
import Text from '../Atoms/generalText.jsx';
import Button from '../Atoms/generalbutton.jsx';
import TextField from '../Atoms/generalTextField.jsx';
import SectionFrame from '../Molecules/SectionFrame.jsx';
import SegmentedControl from '../Molecules/SegmentedControl.jsx';
import { PERIOD_OPTIONS, buildPeriod } from '../../utils/wrappedPeriods.js';
import { localized, t } from '../../i18n/index.js';
import '../Organisms/WrappedBuilder.css';

// The story and its animations are only downloaded once a Wrapped is created
const WrappedStory = lazy(() => import('./WrappedStory.jsx'));

const SOURCE_OPTIONS = localized(() => [
  { value: 'page', label: t('Listening history') },
  { value: 'server', label: t('Play counts') },
]);

const SOURCE_HELP = localized(() => ({
  page: t("Uses the date of each play, from all your devices: exact dates, times and habits. It covers what you've played since Fusabird started keeping your history."),
  server: t('Uses the play counts of the server, which include every app you listen from. “All time” is exact; a specific period is approximate (the server only keeps the last play date of each song) and has no listening habits.'),
}));

const toInputDate = (date) => {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

// Picks the period and creates the Wrapped
function WrappedBuilder() {
  const [periodValue, setPeriodValue] = useState('year');
  const [customFrom, setCustomFrom] = useState(() => toInputDate(new Date(Date.now() - 30 * 86_400_000)));
  const [customTo, setCustomTo] = useState(() => toInputDate(new Date()));
  const [sourceValue, setSourceValue] = useState('page');
  const [activePeriod, setActivePeriod] = useState(null);
  const [error, setError] = useState('');

  const handleCreate = () => {
    const period = buildPeriod(periodValue, customFrom, customTo);
    if (!period) {
      setError(t('Check the dates: the start date must be on or before the end date.'));
      return;
    }
    setError('');
    setActivePeriod({ ...period, source: sourceValue });
  };

  return (
    <>
      <SectionFrame
        page="wrapped"
        menu={<SegmentedControl label={t('Wrapped period')} options={PERIOD_OPTIONS} value={periodValue} onChange={setPeriodValue} />}
      >
        <section className="wrapped-builder">
          <Text text={t('A slideshow of what you listened to in the period you choose: minutes, songs, artists, genres and habits.')} />

          <Text text={t('Where should the data come from?')} variant="song" />
          <SegmentedControl label={t('Data source')} options={SOURCE_OPTIONS} value={sourceValue} onChange={setSourceValue} />
          <Text text={SOURCE_HELP[sourceValue]} />

          {periodValue === 'custom' && (
            <div className="wrapped-builder-dates">
              <TextField id="wrapped-from" label={t('From')} type="date" value={customFrom} onChange={setCustomFrom} />
              <TextField id="wrapped-to" label={t('To')} type="date" value={customTo} onChange={setCustomTo} error={error} />
            </div>
          )}
          {periodValue !== 'custom' && error && <p className="wrapped-builder-error">{error}</p>}

          <div>
            <Button text={t('Create Wrapped')} variant="primary" icon="stats" onClick={handleCreate} />
          </div>
        </section>
      </SectionFrame>

      {activePeriod && (
        <Suspense fallback={null}>
          <WrappedStory period={activePeriod} onClose={() => setActivePeriod(null)} />
        </Suspense>
      )}
    </>
  );
}

export default WrappedBuilder;
