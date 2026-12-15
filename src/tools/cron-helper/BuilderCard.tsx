import type { BuiltField, FieldChoice } from '../../engines/cron/CronBuilder';
import { FIELD_SPECS } from '../../engines/cron/CronField';
import type { Texts } from './CronHelper';
import { BUILT_FIELDS, type CronHelperSession, type CronHelperState } from './CronHelperSession';

interface BuilderCardProps {
  readonly session: CronHelperSession;
  readonly state: CronHelperState;
  readonly t: Texts;
  readonly id: string;
}

/** The steps offered for each field, from the most common. */
const STEPS: Readonly<Record<BuiltField, readonly number[]>> = {
  minute: [2, 3, 5, 10, 15, 20, 30],
  hour: [2, 3, 4, 6, 8, 12],
  dayOfMonth: [2, 3, 5, 7, 10, 14, 15],
  month: [2, 3, 4, 6],
  dayOfWeek: [],
};

/** The value picked first when "Only these" is chosen. */
const FIRST: Readonly<Record<BuiltField, number>> = {
  minute: 0,
  hour: 9,
  dayOfMonth: 1,
  month: 1,
  dayOfWeek: 1,
};

/** The values of a field as chips, Monday first for the days of the week. */
function valuesOf(field: BuiltField): readonly number[] {
  if (field === 'dayOfWeek') return [1, 2, 3, 4, 5, 6, 0];
  const { min, max } = FIELD_SPECS[field];
  return Array.from({ length: max - min + 1 }, (_, index) => min + index);
}

function chipLabel(field: BuiltField, value: number, t: Texts): string {
  if (field === 'month') return t.builder.months[value - 1] ?? String(value);
  if (field === 'dayOfWeek') return t.builder.days[value] ?? String(value);
  return String(value);
}

/** Each field of the line picked with a few clicks: every value, every n, or some values. */
export function BuilderCard({ session, state, t, id }: BuilderCardProps): React.JSX.Element {
  const b = t.builder;
  const { choices } = state;
  const reboot = state.parsed?.ok === true && state.parsed.value.isReboot;
  return (
    <section className="cron-card cron-input" aria-labelledby={`${id}-builder`}>
      <h2 id={`${id}-builder`}>{b.title}</h2>
      {choices === undefined ? (
        <p className="cron-hint">{reboot ? b.rebootUnusable : b.unusable}</p>
      ) : (
        BUILT_FIELDS.map((field) => (
          <FieldPicker
            key={field}
            field={field}
            choice={choices[field]}
            t={t}
            id={`${id}-${field}`}
            choose={(choice) => {
              session.choose(field, choice);
            }}
          />
        ))
      )}
    </section>
  );
}

function FieldPicker({
  field,
  choice,
  t,
  id,
  choose,
}: {
  readonly field: BuiltField;
  readonly choice: FieldChoice;
  readonly t: Texts;
  readonly id: string;
  readonly choose: (choice: FieldChoice) => void;
}): React.JSX.Element {
  const b = t.builder;
  const steps = STEPS[field];
  const stepOptions =
    choice.kind === 'step' && !steps.includes(choice.step) ? [...steps, choice.step] : steps;
  const kinds =
    steps.length > 0 ? (['every', 'step', 'values'] as const) : (['every', 'values'] as const);
  const picked = choice.kind === 'values' ? choice.values : [];
  return (
    <fieldset className="cron-picker">
      <legend>{t.fieldTitles[field]}</legend>
      <div className="cron-kinds">
        {kinds.map((kind) => (
          <label key={kind}>
            <input
              type="radio"
              name={`${id}-kind`}
              checked={choice.kind === kind}
              onChange={() => {
                if (kind === 'every') choose({ kind: 'every' });
                else if (kind === 'step') choose({ kind: 'step', step: steps[0] ?? 2 });
                else choose({ kind: 'values', values: [FIRST[field]] });
              }}
            />
            {kind === 'every' ? b.everyOf[field] : kind === 'step' ? b.step : b.values}
          </label>
        ))}
      </div>
      {choice.kind === 'custom' && <p className="cron-hint">{b.custom(choice.source)}</p>}
      {choice.kind === 'step' && (
        <div className="cron-select">
          <label htmlFor={`${id}-step`}>{b.stepLabel(b.units[field])}</label>
          <span className="cron-select-box">
            <select
              id={`${id}-step`}
              value={choice.step}
              onChange={(event) => {
                choose({ kind: 'step', step: Number(event.target.value) });
              }}
            >
              {stepOptions.map((step) => (
                <option key={step} value={step}>
                  {step}
                </option>
              ))}
            </select>
          </span>
        </div>
      )}
      {choice.kind === 'values' && (
        <ul className={`cron-chips is-${field}`} aria-label={t.fieldTitles[field]}>
          {valuesOf(field).map((value) => {
            const on = picked.includes(value);
            return (
              <li key={value}>
                <button
                  type="button"
                  className="cron-chip"
                  aria-pressed={on}
                  onClick={() => {
                    choose({
                      kind: 'values',
                      values: on ? picked.filter((kept) => kept !== value) : [...picked, value],
                    });
                  }}
                >
                  {chipLabel(field, value, t)}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </fieldset>
  );
}
