import { useId } from 'react';

import { useMessages } from '../../app/i18n/translations';
import { PIN_DIGITS, type PinOptions } from '../../engines/random/PinPolicy';
import { NumberField } from './NumberField';
import { COUNT } from './PasswordsSession';
import { easyExamples } from './settingsInfo';
import { texts } from './texts';

interface PinSettingsProps {
  readonly options: PinOptions;
  readonly count: number;
  readonly onChange: (change: Partial<PinOptions>) => void;
  readonly onCount: (count: number) => void;
}

/** Number of digits, easy codes left out, how many (spec A3). */
export function PinSettings({
  options,
  count,
  onChange,
  onCount,
}: PinSettingsProps): React.JSX.Element {
  const t = useMessages(texts);
  const id = useId();
  return (
    <section className="pw-card pw-settings" aria-label={t.settings}>
      <div className="pw-settings-grid">
        <NumberField
          label={t.digits}
          value={options.digits}
          min={PIN_DIGITS.min}
          max={PIN_DIGITS.max}
          slider
          onChange={(digits) => {
            onChange({ digits });
          }}
        />
        <div className="pw-field">
          <label className="pw-check">
            <input
              type="checkbox"
              checked={options.avoidEasy}
              aria-describedby={`${id}-easy`}
              onChange={(event) => {
                onChange({ avoidEasy: event.target.checked });
              }}
            />
            {t.avoidEasy}
          </label>
          <p className="pw-hint pw-hint-tight" id={`${id}-easy`}>
            {t.easyExamples(easyExamples(options.digits))}
          </p>
        </div>
        <NumberField
          label={t.count}
          value={count}
          min={COUNT.min}
          max={COUNT.max}
          onChange={onCount}
        />
      </div>
    </section>
  );
}
