import { useEffect, useId, useMemo, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { useMessages } from '../../app/i18n/translations';
import { NumberDisplay } from '../../engines/units/NumberDisplay';
import { MAX_INPUT_LENGTH } from '../../engines/units/NumberReader';
import { AffineUnit, type Unit } from '../../engines/units/Unit';
import { UnitCatalog } from '../../engines/units/UnitCatalog';
import type { Formula } from '../../engines/units/UnitConverter';
import { Icon } from '../../ui/icons';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { CategoryPicker } from './CategoryPicker';
import { categoryTabId } from './categoryTab';
import {
  chooseUnit,
  showsReading,
  stateFor,
  swap,
  typed,
  viewOf,
  type ConverterState,
  type ConverterView,
  type Side,
} from './converterModel';
import { UNIT_CONVERTER_ID } from './definition';
import { texts, type UnitTexts } from './texts';
import { CopyLabel } from './CopyLabel';
import { inline, spoken } from './inlineNumber';
import { UnitList } from './UnitList';
import { inSentence } from './unitName';
import { useComputerLayout } from './useComputerLayout';

/** How long « Copié » stays (spec 2.1, point 6). */
const COPIED_MS = 2_000;

/** « km = mi × 1,609344 », « °C = (°F - 32) × 5 ⁄ 9 » (spec 2.5). */
function formulaText(formula: Formula, from: string, to: string, display: NumberDisplay): string {
  const n = (value: number): string => inline(display.display(value));
  const signed = (value: number): string => `${value < 0 ? '\u2212' : '+'} ${n(Math.abs(value))}`;
  switch (formula.kind) {
    case 'scale':
      return `${to} = ${from} × ${n(formula.factor)}`;
    case 'inverse':
      return `${to} = ${n(formula.numerator)} ÷ ${from}`;
    case 'shift':
      return `${to} = ${from} ${signed(formula.offset)}`;
    case 'shift-scale': {
      const ratio = `${String(formula.ratio.num)} ⁄ ${String(formula.ratio.den)}`;
      return formula.offset === 0
        ? `${to} = ${from} × ${ratio}`
        : `${to} = (${from} ${signed(formula.offset)}) × ${ratio}`;
    }
    case 'scale-shift': {
      const ratio = `${String(formula.ratio.num)} ⁄ ${String(formula.ratio.den)}`;
      return `${to} = ${from} × ${ratio} ${signed(formula.offset)}`;
    }
  }
}

function fieldError(
  view: ConverterView,
  side: Side,
  symbol: string,
  display: NumberDisplay,
  t: UnitTexts,
): string | undefined {
  const error = view.error;
  if (error?.side !== side) return undefined;
  if (error.kind !== 'below-absolute-zero') return t.errors[error.kind];
  const unit = side === 'from' ? view.fromUnit : view.toUnit;
  return t.errors['below-absolute-zero'](
    `${inline(display.display(error.value ?? 0))}\u00a0${symbol}`,
    `${inline(display.display(unit instanceof AffineUnit ? unit.absoluteZero : 0))}\u00a0${symbol}`,
  );
}

interface UnitConverterProps {
  readonly initial: ConverterState;
}

/**
 * The unit converter (spec unit-converter.md, mock-up unit-converter.html): the category
 * bar, the « De » / ⇄ / « Vers » card, the formula and the value in every unit.
 */
export function UnitConverter({ initial }: UnitConverterProps): React.JSX.Element {
  const locale = useLocale();
  const t = useMessages(texts);
  const display = useMemo(() => new NumberDisplay(locale), [locale]);
  const [state, setState] = useState(initial);
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState<string | undefined>();
  const [copyFailed, setCopyFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const id = useId();
  const panelId = `${id}-panel`;

  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  const computer = useComputerLayout();
  const view = viewOf(state, display);

  /** Every change of the page; a failed copy is no longer news once something changed. */
  function update(change: (now: ConverterState) => ConverterState): void {
    if (copyFailed) {
      setCopyFailed(false);
      setStatus('');
    }
    setState(change);
  }
  const category = UnitCatalog.category(state.category);
  const symbolOf = (unit: Unit): string => unit.symbol[locale];
  const nameOf = (unit: Unit): string => unit.name[locale];

  function copy(key: string, value: number): void {
    const text = display.copy(value);
    clearTimeout(timer.current);
    const done = (): void => {
      setCopyFailed(false);
      setCopied(key);
      setStatus(t.copied);
      timer.current = setTimeout(() => {
        setCopied(undefined);
        setStatus('');
      }, COPIED_MS);
    };
    const failed = (): void => {
      setCopied(undefined);
      setCopyFailed(true);
      setStatus(t.copyFailed);
    };
    // Outside a secure context there is no clipboard at all: the call throws (E7).
    try {
      navigator.clipboard.writeText(text).then(done, failed);
    } catch {
      failed();
    }
  }

  function side(which: Side): React.JSX.Element {
    const unit = which === 'from' ? view.fromUnit : view.toUnit;
    const text = which === 'from' ? view.fromText : view.toText;
    const value = which === 'from' ? view.fromValue : view.toValue;
    const error = fieldError(view, which, symbolOf(unit), display, t);
    const reading =
      view.error === undefined &&
      state.edited === which &&
      view.typedValue !== undefined &&
      showsReading(view.notation, locale === 'fr' ? ',' : '.')
        ? t.read(inline(display.display(view.typedValue)))
        : undefined;
    const hintId = `${id}-${which}-hint`;
    const sideName = which === 'from' ? t.from : t.to;
    return (
      <div className="unit-side">
        <p className="unit-label" aria-hidden="true">
          {sideName}
        </p>
        <label className="unit-select">
          <span className="visually-hidden">{which === 'from' ? t.fromUnit : t.toUnit}</span>
          <select
            value={unit.id}
            onChange={(event) => {
              update((now) => chooseUnit(now, which, event.target.value));
            }}
          >
            {category.groups.map((group, index) => {
              const options = group.units.map((each) => (
                <option key={each.id} value={each.id}>
                  {`${nameOf(each)} (${symbolOf(each)})`}
                </option>
              ));
              return group.name === undefined ? (
                options
              ) : (
                <optgroup key={index} label={group.name[locale]}>
                  {options}
                </optgroup>
              );
            })}
          </select>
          <Icon name="chevron-down" size={16} />
        </label>
        <div
          className={`unit-field${which === 'to' ? ' has-copy' : ''}${error === undefined ? '' : ' is-invalid'}`}
        >
          <input
            className="unit-input"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            maxLength={MAX_INPUT_LENGTH}
            placeholder="—"
            value={text}
            aria-label={t.fieldName(inSentence(nameOf(unit)))}
            aria-invalid={error === undefined ? undefined : true}
            aria-describedby={error === undefined && reading === undefined ? undefined : hintId}
            onChange={(event) => {
              const next = event.target.value;
              update((now) => typed(now, which, next));
            }}
          />
          {which === 'to' ? (
            <button
              type="button"
              className="icon-button"
              aria-label={
                value === undefined
                  ? t.copy
                  : t.copyValue(spoken(display.display(value), symbolOf(unit), t))
              }
              title={t.copy}
              disabled={value === undefined}
              onClick={() => {
                if (value !== undefined) copy('to', value);
              }}
            >
              <CopyLabel copied={copied === 'to'} t={t} />
            </button>
          ) : null}
        </div>
        {error === undefined ? null : (
          <p className="unit-hint is-error" id={hintId}>
            <Icon name="info" size={16} />
            {error}
          </p>
        )}
        {reading === undefined ? null : (
          <p className="unit-hint" id={hintId}>
            {reading}
          </p>
        )}
      </div>
    );
  }

  const fromSymbol = symbolOf(view.fromUnit);
  const toSymbol = symbolOf(view.toUnit);
  const title =
    view.fromValue === undefined
      ? t.everyUnitEmpty
      : t.everyUnit(inline(display.display(view.fromValue)), fromSymbol);

  return (
    <div className="unit-tool">
      <ToolBand
        toolId={UNIT_CONVERTER_ID}
        toolName={t.toolName}
        description={t.subtitle}
        icon="units"
        tint="violet"
      />
      <div className="unit-page">
        <CategoryPicker
          current={state.category}
          label={t.category}
          buttonLabel={t.categoryChosen(category.name[locale])}
          panelId={panelId}
          onSelect={(next) => {
            update(() => stateFor(next));
          }}
        />
        {/* A tab panel only where the tabs show: on a phone the menu stands alone. */}
        <div
          className="unit-panel"
          role={computer ? 'tabpanel' : undefined}
          id={panelId}
          aria-labelledby={computer ? categoryTabId(state.category) : undefined}
        >
          <div className="unit-card">
            {side('from')}
            <button
              type="button"
              className="icon-button icon-button-outlined unit-swap"
              aria-label={t.swap(toSymbol, fromSymbol)}
              title={t.swap(toSymbol, fromSymbol)}
              onClick={() => {
                update((now) => swap(now, display));
              }}
            >
              <Icon name="swap" size={20} />
            </button>
            {side('to')}
          </div>
          <p className="unit-formula">
            <Icon name="info" size={16} />
            <span aria-live="polite">
              {t.formula}{' '}
              <strong>{formulaText(view.formula, fromSymbol, toSymbol, display)}</strong>
            </span>
          </p>
          {copyFailed ? <p className="unit-copy-error">{t.copyFailed}</p> : null}
          <p className="visually-hidden" role="status">
            {status}
          </p>
          <UnitList
            title={title}
            category={category}
            view={view}
            display={display}
            copied={copied}
            t={t}
            onPick={(unit) => {
              update((now) => chooseUnit(now, 'to', unit));
            }}
            onCopy={copy}
          />
        </div>
        <ToolHelp
          steps={t.help.steps}
          tips={t.help.tips}
          action={
            <button
              type="button"
              className="btn btn-small"
              onClick={() => {
                update(() => stateFor('temperature', { from: 'f', to: 'c', value: 72 }));
              }}
            >
              {t.help.example}
            </button>
          }
        />
      </div>
    </div>
  );
}
