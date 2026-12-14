import { useMessages } from '../../app/i18n/translations';
import type { TwosComplementRow } from '../../engines/number-bases/BitWidth';
import { RadixFormatter, type FormatOptions } from '../../engines/number-bases/RadixFormatter';
import { texts } from './texts';

interface TwosComplementProps {
  readonly rows: readonly TwosComplementRow[];
  readonly format: FormatOptions;
}

/** The number written in each width, as the bits it takes there. */
export function TwosComplement({ rows, format }: TwosComplementProps): React.JSX.Element {
  const t = useMessages(texts);
  // Always grouped, so that 64 digits can be read; the capitals and the separator are the user's.
  const formatter = new RadixFormatter({
    ...format,
    grouping: format.grouping === 'none' ? 'standard' : format.grouping,
    prefix: false,
  });
  // Two hexadecimal digits need no groups.
  const whole = new RadixFormatter({ ...format, grouping: 'none', prefix: false });
  return (
    <section className="nb-card nb-twos" aria-labelledby="nb-twos-title">
      <div className="nb-card-head">
        <h2 id="nb-twos-title">{t.twosTitle}</h2>
      </div>
      <p className="nb-hint nb-twos-note">{t.twosNote}</p>
      <ul className="nb-rows">
        {rows.map(({ width, status, pattern }) => (
          <li key={width} className={`nb-row nb-row-${status}`}>
            <div className="nb-row-head">
              <strong>{t.rowWidth(width)}</strong>
              <span className="nb-row-status">{t.rowStatus[status]}</span>
            </div>
            {pattern !== undefined && (
              <dl>
                <dt>{t.rowBinary}</dt>
                <dd>{formatter.format(pattern, 2, width)}</dd>
                <dt>{t.rowHex}</dt>
                <dd>{(width === 8 ? whole : formatter).format(pattern, 16, width / 4)}</dd>
              </dl>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
