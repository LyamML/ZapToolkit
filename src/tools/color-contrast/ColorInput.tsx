import { useId } from 'react';

import { Icon } from '../../ui/icons';
import type { ColorField } from './ColorContrastSession';

interface ColorInputProps {
  readonly label: string;
  readonly field: ColorField;
  readonly placeholder: string;
  readonly pickLabel: string;
  readonly problem: string;
  readonly onChange: (input: string) => void;
}

/** One colour: typed in any CSS syntax, or picked with the browser's colour picker. */
export function ColorInput({
  label,
  field,
  placeholder,
  pickLabel,
  problem,
  onChange,
}: ColorInputProps): React.JSX.Element {
  const id = useId();
  const unreadable = field.input.trim() !== '' && field.color === undefined;
  return (
    <div className="cc-field">
      <label htmlFor={`${id}-text`}>{label}</label>
      <div className="cc-field-row">
        <input
          type="color"
          className="cc-picker"
          aria-label={pickLabel}
          value={field.color?.toHex6() ?? '#000000'}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
        <input
          id={`${id}-text`}
          type="text"
          className="cc-input"
          value={field.input}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          aria-invalid={unreadable}
          aria-describedby={unreadable ? `${id}-problem` : undefined}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      </div>
      {unreadable && (
        <p className="cc-error" id={`${id}-problem`} role="alert">
          <Icon name="alert" size={16} />
          {problem}
        </p>
      )}
    </div>
  );
}
