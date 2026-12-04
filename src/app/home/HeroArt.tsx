/*
 * Drawing of the drop zone: a large faded bolt behind three sheets of paper
 * (an invoice, a letter, a report). Purely decorative. The sheets keep their paper
 * colours in both themes, like a photo would.
 */

const SHEETS = [
  <>
    <rect width="104" height="147" rx="3" fill="#FFFFFF" />
    <rect x="9" y="12" width="48" height="4" rx="2" fill="#3A372E" />
    <rect x="9" y="24" width="86" height="7" fill="#EFEBDF" />
    <rect x="11" y="33" width="21" height="2" rx="1" fill="#D9D4C5" />
    <rect x="49" y="33" width="14" height="2" rx="1" fill="#D9D4C5" />
    <rect x="79" y="33" width="14" height="2" rx="1" fill="#3A372E" opacity=".55" />
    <rect x="11" y="40" width="19" height="2" rx="1" fill="#D9D4C5" />
    <rect x="49" y="40" width="16" height="2" rx="1" fill="#D9D4C5" />
    <rect x="79" y="40" width="14" height="2" rx="1" fill="#3A372E" opacity=".55" />
    <rect x="11" y="47" width="25" height="2" rx="1" fill="#D9D4C5" />
    <rect x="49" y="47" width="12" height="2" rx="1" fill="#D9D4C5" />
    <rect x="79" y="47" width="14" height="2" rx="1" fill="#3A372E" opacity=".55" />
    <rect x="11" y="54" width="19" height="2" rx="1" fill="#D9D4C5" />
    <rect x="49" y="54" width="11" height="2" rx="1" fill="#D9D4C5" />
    <rect x="79" y="54" width="14" height="2" rx="1" fill="#3A372E" opacity=".55" />
    <rect x="11" y="61" width="18" height="2" rx="1" fill="#D9D4C5" />
    <rect x="49" y="61" width="16" height="2" rx="1" fill="#D9D4C5" />
    <rect x="79" y="61" width="14" height="2" rx="1" fill="#3A372E" opacity=".55" />
    <rect x="11" y="68" width="26" height="2" rx="1" fill="#D9D4C5" />
    <rect x="49" y="68" width="14" height="2" rx="1" fill="#D9D4C5" />
    <rect x="79" y="68" width="14" height="2" rx="1" fill="#3A372E" opacity=".55" />
    <rect x="11" y="75" width="30" height="2" rx="1" fill="#D9D4C5" />
    <rect x="49" y="75" width="10" height="2" rx="1" fill="#D9D4C5" />
    <rect x="79" y="75" width="14" height="2" rx="1" fill="#3A372E" opacity=".55" />
    <rect x="11" y="82" width="21" height="2" rx="1" fill="#D9D4C5" />
    <rect x="49" y="82" width="18" height="2" rx="1" fill="#D9D4C5" />
    <rect x="79" y="82" width="14" height="2" rx="1" fill="#3A372E" opacity=".55" />
    <rect x="11" y="89" width="26" height="2" rx="1" fill="#D9D4C5" />
    <rect x="49" y="89" width="15" height="2" rx="1" fill="#D9D4C5" />
    <rect x="79" y="89" width="14" height="2" rx="1" fill="#3A372E" opacity=".55" />
    <rect x="11" y="96" width="22" height="2" rx="1" fill="#D9D4C5" />
    <rect x="49" y="96" width="12" height="2" rx="1" fill="#D9D4C5" />
    <rect x="79" y="96" width="14" height="2" rx="1" fill="#3A372E" opacity=".55" />
    <rect x="11" y="103" width="19" height="2" rx="1" fill="#D9D4C5" />
    <rect x="49" y="103" width="14" height="2" rx="1" fill="#D9D4C5" />
    <rect x="79" y="103" width="14" height="2" rx="1" fill="#3A372E" opacity=".55" />
    <rect x="65" y="114" width="30" height="4" rx="2" fill="#3A372E" />
    <rect x="9" y="126" width="80" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="131" width="56" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="136" width="57" height="2" rx="1" fill="#D9D4C5" />
  </>,
  <>
    <rect width="104" height="147" rx="3" fill="#FFFFFF" />
    <rect x="9" y="12" width="37" height="4" rx="2" fill="#3A372E" />
    <rect x="9" y="22" width="86" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="27" width="86" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="32" width="35" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="41" width="86" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="46" width="86" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="51" width="86" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="56" width="49" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="65" width="86" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="70" width="86" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="75" width="86" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="80" width="68" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="89" width="86" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="94" width="86" height="2" rx="1" fill="#D9D4C5" />
  </>,
  <>
    <rect width="104" height="147" rx="3" fill="#FFFFFF" />
    <rect x="9" y="10" width="14" height="14" rx="3" fill="#1C1A14" />
    <rect x="27" y="14" width="30" height="3" rx="1.5" fill="#3A372E" />
    <rect x="27" y="19" width="20" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="40" width="70" height="5" rx="2" fill="#3A372E" />
    <rect x="9" y="49" width="52" height="5" rx="2" fill="#3A372E" />
    <rect x="9" y="64" width="82" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="69" width="68" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="74" width="84" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="79" width="78" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="84" width="83" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="89" width="71" height="2" rx="1" fill="#D9D4C5" />
    <rect x="9" y="88" width="40" height="2" rx="1" fill="#D9D4C5" />
  </>,
];

/** Tilt of each sheet, from back to front (see `.hero-sheet` in home.css). */
const TILTS = ['tilt-back', 'tilt-middle', 'tilt-front'] as const;

export function HeroArt(): React.JSX.Element {
  return (
    <>
      <span className="hero-bolt">
        <svg width="190" height="336" viewBox="20 12 52 68" aria-hidden="true" focusable="false">
          <path d="M52 14 L22 52 H42 L36 78 L70 38 H50 Z" />
        </svg>
      </span>
      <span className="hero-sheets">
        {SHEETS.map((sheet, index) => (
          <span key={TILTS[index]} className={`hero-sheet ${TILTS[index] ?? ''}`}>
            <svg width="78" height="110" viewBox="0 0 104 147" aria-hidden="true" focusable="false">
              {sheet}
            </svg>
          </span>
        ))}
      </span>
    </>
  );
}
