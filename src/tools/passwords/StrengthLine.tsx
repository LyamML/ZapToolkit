import { useId, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { useMessages } from '../../app/i18n/translations';
import { segmentsOf, type StrengthLevel } from '../../engines/random/StrengthLevel';
import { Icon } from '../../ui/icons';
import { texts } from './texts';

interface StrengthLineProps {
  /** Unset while nothing is drawn: the meter is empty. */
  readonly strength?: { readonly bits: number; readonly level: StrengthLevel };
}

/** The 4-segment meter, its step in words and the bits: never the colour alone (spec § 3). */
export function StrengthLine({ strength }: StrengthLineProps): React.JSX.Element {
  const t = useMessages(texts);
  const locale = useLocale();
  const id = useId();
  const [explained, setExplained] = useState(false);
  if (strength === undefined) {
    return (
      <div className="pw-strength">
        <div className="pw-meter" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
      </div>
    );
  }
  // Rounded down: the shown bits never reach a step the value is below.
  const bits = Math.floor(strength.bits);
  const bitsText = t.bits(bits.toLocaleString(locale));
  const levelText = t.levels[strength.level];
  return (
    <div className="pw-strength">
      <div
        className={`pw-meter pw-meter-${String(segmentsOf(strength.level))}`}
        role="meter"
        aria-label={t.strength}
        aria-valuemin={0}
        aria-valuemax={Math.max(128, bits)}
        aria-valuenow={bits}
        aria-valuetext={`${levelText}, ${bitsText}`}
      >
        <i />
        <i />
        <i />
        <i />
      </div>
      <p className="pw-strength-text">
        <strong>{levelText}</strong>
        <span>{bitsText}</span>
        <button
          type="button"
          className="pw-info"
          aria-label={t.bitsInfo}
          aria-expanded={explained}
          aria-controls={`${id}-why`}
          onClick={() => {
            setExplained(!explained);
          }}
        >
          <Icon name="info" size={18} />
        </button>
      </p>
      <p className="pw-hint" id={`${id}-why`} hidden={!explained}>
        {t.bitsMeaning}
      </p>
    </div>
  );
}
