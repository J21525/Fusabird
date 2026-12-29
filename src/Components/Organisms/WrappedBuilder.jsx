import { lazy, Suspense, useState } from 'react';
import Text from '../Atoms/generalText.jsx';
import Button from '../Atoms/generalbutton.jsx';
import TextField from '../Atoms/generalTextField.jsx';
import SegmentedControl from '../Molecules/SegmentedControl.jsx';
import { PERIOD_OPTIONS, buildPeriod } from '../../utils/wrappedPeriods.js';
import '../Organisms/WrappedBuilder.css';

// The story and its animations are only downloaded once a Wrapped is created
const WrappedStory = lazy(() => import('./WrappedStory.jsx'));

const SOURCE_OPTIONS = [
  { value: 'page', label: 'This app' },
  { value: 'navidrome', label: 'My Navidrome account' },
];

const SOURCE_HELP = {
  page: "Uses the history this app logs on this device whenever you listen to something: exact dates, times and habits. It only covers what you've played here since logging started.",
  navidrome: 'Uses your Navidrome play counts, which include every app you listen from. “All time” is exact; a specific period is approximate (Navidrome only keeps the last play date of each song) and has no listening habits.',
};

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
      setError('Check the dates: the start date must be on or before the end date.');
      return;
    }
    setError('');
    setActivePeriod({ ...period, source: sourceValue });
  };

  return (
    <section className="wrapped-builder">
      <Text text="Create your Wrapped" variant="section" />
      <Text text="A slideshow of what you listened to in the period you choose: minutes, songs, artists, genres and habits." />

      <Text text="Where should the data come from?" variant="song" />
      <SegmentedControl label="Data source" options={SOURCE_OPTIONS} value={sourceValue} onChange={setSourceValue} />
      <Text text={SOURCE_HELP[sourceValue]} />

      <Text text="Which period?" variant="song" />
      <SegmentedControl label="Wrapped period" options={PERIOD_OPTIONS} value={periodValue} onChange={setPeriodValue} />

      {periodValue === 'custom' && (
        <div className="wrapped-builder-dates">
          <TextField id="wrapped-from" label="From" type="date" value={customFrom} onChange={setCustomFrom} />
          <TextField id="wrapped-to" label="To" type="date" value={customTo} onChange={setCustomTo} error={error} />
        </div>
      )}
      {periodValue !== 'custom' && error && <p className="wrapped-builder-error">{error}</p>}

      <div>
        <Button text="Create Wrapped" variant="primary" icon="sparkle" onClick={handleCreate} />
      </div>


      {activePeriod && (
        <Suspense fallback={null}>
          <WrappedStory period={activePeriod} onClose={() => setActivePeriod(null)} />
        </Suspense>
      )}
    </section>
  );
}

export default WrappedBuilder;
