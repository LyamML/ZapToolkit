import { useLocale } from '../../app/i18n/LocaleContext';
import type { NumberDisplay } from '../../engines/units/NumberDisplay';
import type { UnitCategory } from '../../engines/units/UnitCatalog';
import { Icon } from '../../ui/icons';
import type { ConverterView, RowValue } from './converterModel';
import type { UnitTexts } from './texts';
import { NumberText } from './numberText';

interface UnitListProps {
  readonly title: string;
  readonly category: UnitCategory;
  readonly view: ConverterView;
  readonly display: NumberDisplay;
  /** The key of the value just copied: its button shows a tick for a moment. */
  readonly copied: string | undefined;
  readonly t: UnitTexts;
  readonly onPick: (unit: string) => void;
  readonly onCopy: (key: string, value: number) => void;
}

/**
 * « 1 mi dans toutes les unités » (spec 3, A5, A6): one line per unit, by group. Clicking a
 * line makes its unit the one converted to; each line has its own Copy button.
 */
export function UnitList({
  title,
  category,
  view,
  display,
  copied,
  t,
  onPick,
  onCopy,
}: UnitListProps): React.JSX.Element {
  const locale = useLocale();
  const values = new Map(view.rows.map((row) => [row.unit.id, row.value]));

  function valueText(value: RowValue | undefined): React.JSX.Element {
    if (value?.kind === 'value') {
      return (
        <span className="unit-row-value">
          <NumberText shown={display.display(value.value)} t={t} />
        </span>
      );
    }
    if (value?.kind === 'error') {
      return <span className="unit-row-value is-note">{t.errors[value.error]}</span>;
    }
    return <span className="unit-row-value is-dash">—</span>;
  }

  return (
    <section className="unit-all" aria-label={title}>
      <h2>{title}</h2>
      <ul className="unit-list">
        {category.groups.map((group, index) => (
          <li key={index} className="unit-group-item">
            {group.name === undefined ? null : (
              <p className="unit-group" aria-hidden="true">
                {group.name[locale]}
              </p>
            )}
            <ul>
              {group.units.map((unit) => {
                const value = values.get(unit.id);
                const current = unit.id === view.toUnit.id;
                const symbol = unit.symbol[locale];
                const copyKey = `row-${unit.id}`;
                return (
                  <li
                    key={unit.id}
                    className="unit-row"
                    aria-current={current ? 'true' : undefined}
                  >
                    <button
                      type="button"
                      className="unit-row-pick"
                      onClick={() => {
                        onPick(unit.id);
                      }}
                    >
                      <span className="unit-row-name">{unit.name[locale]}</span>
                      <span className="unit-row-amount">
                        {valueText(value)}
                        <span className="unit-row-symbol">{symbol}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      title={t.copy}
                      aria-label={
                        value?.kind === 'value'
                          ? t.copyValue(`${display.copy(value.value)} ${symbol}`)
                          : t.copy
                      }
                      disabled={value?.kind !== 'value'}
                      onClick={() => {
                        if (value?.kind === 'value') onCopy(copyKey, value.value);
                      }}
                    >
                      <Icon name={copied === copyKey ? 'check' : 'copy'} size={18} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
