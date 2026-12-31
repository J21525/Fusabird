import Select from '../Atoms/generalSelect.jsx';
import { LANGUAGES, languageName, localized, t } from '../../i18n/index.js';

const OPTIONS = localized(() => [
  { value: 'auto', label: t('Same as the browser') },
  ...LANGUAGES.map((code) => ({ value: code, label: languageName(code) })),
]);

// value: 'auto' or a language of src/i18n
function LanguageSelect({ value, onChange, label }) {
  return <Select options={OPTIONS} value={LANGUAGES.includes(value) ? value : 'auto'} onChange={onChange} label={label} />;
}

export default LanguageSelect;
