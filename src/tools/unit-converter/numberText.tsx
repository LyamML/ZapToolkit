import type { DisplayedNumber } from '../../engines/units/NumberDisplay';
import type { UnitTexts } from './texts';

/** A number on screen; a power of ten is read out in words (spec A7). */
export function NumberText({
  shown,
  t,
}: {
  readonly shown: DisplayedNumber;
  readonly t: UnitTexts;
}): React.JSX.Element {
  if (shown.kind === 'plain') return <>{shown.text}</>;
  return (
    <>
      <span aria-hidden="true">
        {shown.mantissa} × 10<sup>{superscriptFree(shown.exponent)}</sup>
      </span>
      <span className="visually-hidden">{t.timesTenToThe(shown.mantissa, shown.exponent)}</span>
    </>
  );
}

/** The exponent written in a `<sup>`: plain digits and a true minus sign. */
function superscriptFree(exponent: number): string {
  return exponent < 0 ? `\u2212${String(-exponent)}` : String(exponent);
}
