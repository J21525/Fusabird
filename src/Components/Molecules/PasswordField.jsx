import { useState } from 'react';
import TextField from '../Atoms/generalTextField.jsx';
import IconButton from '../Atoms/generalIconButton.jsx';
import { t } from '../../i18n/index.js';

// Password field with a show/hide toggle
function PasswordField({ id, label = t('Password'), value, onChange, error, disabled, readOnly, autoFocus, autoComplete = 'current-password' }) {
  const [isVisible, setIsVisible] = useState(false);
  const shown = isVisible && !readOnly;

  return (
    <TextField
      id={id}
      label={label}
      type={shown ? 'text' : 'password'}
      name="password"
      autoComplete={autoComplete}
      value={value}
      onChange={onChange}
      error={error}
      disabled={disabled}
      readOnly={readOnly}
      autoFocus={autoFocus}
      maxLength={256}
    >
      {!readOnly && (
        <IconButton
          icon={shown ? 'eye-off' : 'eye'}
          label={shown ? t('Hide password') : t('Show password')}
          size={20}
          disabled={disabled}
          onClick={() => setIsVisible((visible) => !visible)}
        />
      )}
    </TextField>
  );
}

export default PasswordField;
