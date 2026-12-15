import { useId, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { ipKindOf } from '../../engines/ip/IpKind';
import type { IpNetwork } from '../../engines/ip/IpNetwork';
import { Icon } from '../../ui/icons';
import { formatCount, formatSize } from './format';
import { SPLIT_LIMIT, type IpSession, type IpState, type SplitBy } from './IpSession';
import { texts } from './texts';
import { CopyAllButton, CopyButton, Field, Values, type ValueRow } from './Values';

/** A list of networks, each with its addresses and a copy button. */
function NetworkList({ networks }: { readonly networks: readonly IpNetwork[] }): React.JSX.Element {
  const id = useId();
  return (
    <ol className="ipc-list">
      {networks.map((network, index) => {
        const text = network.toString();
        return (
          <li key={text}>
            <span className="ipc-list-number" aria-hidden="true">
              {index + 1}
            </span>
            <span className="ipc-list-main">
              <code>{text}</code>
              <small>
                {network.network.toString()} – {network.last.toString()}
              </small>
            </span>
            <CopyButton id={`${id}-${String(index)}`} text={text} label={text} />
          </li>
        );
      })}
    </ol>
  );
}

/** A number field of the split, kept as typed until it reads as a whole number. */
function NumberField({
  label,
  hint,
  value,
  min,
  max,
  onChange,
}: {
  readonly label: string;
  readonly hint?: string | undefined;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly onChange: (value: number) => void;
}): React.JSX.Element {
  const id = useId();
  // What is typed, while it is not a number yet (an emptied field); the value otherwise.
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="ipc-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="ipc-input ipc-number"
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={draft ?? String(value)}
        aria-describedby={hint === undefined ? undefined : `${id}-hint`}
        onChange={(event) => {
          const next = event.target.valueAsNumber;
          if (Number.isFinite(next)) {
            setDraft(null);
            onChange(next);
          } else {
            setDraft(event.target.value);
          }
        }}
        onBlur={() => {
          setDraft(null);
        }}
      />
      {hint !== undefined && (
        <p className="ipc-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  );
}

export function SplitPanel({
  session,
  state,
}: {
  readonly session: IpSession;
  readonly state: IpState['split'];
}): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const s = t.split;
  const id = useId();
  const { result } = state;
  const bits = result.ok ? result.network.address.bits : 128;
  const ways: readonly [SplitBy, string][] = [
    ['count', s.byCount],
    ['prefix', s.byPrefix],
  ];
  return (
    <>
      <div className="ipc-card ipc-form">
        <Field
          label={s.field}
          value={state.input}
          hint={t.subnet.hint}
          error={result.ok ? undefined : t.errors[result.error]}
          onChange={(value) => {
            session.setSplitInput(value);
          }}
        />
        <fieldset className="ipc-choice">
          <legend>{s.by}</legend>
          {ways.map(([by, label]) => (
            <label key={by} className="ipc-check">
              <input
                type="radio"
                name={`${id}-by`}
                checked={state.by === by}
                onChange={() => {
                  session.setSplitBy(by);
                }}
              />
              {label}
            </label>
          ))}
        </fieldset>
        {state.by === 'count' ? (
          <NumberField
            label={s.count}
            hint={s.countHint}
            value={state.count}
            min={1}
            max={2 ** 30}
            onChange={(count) => {
              session.setSplitCount(count);
            }}
          />
        ) : (
          <NumberField
            label={s.prefix}
            value={state.prefix}
            min={0}
            max={bits}
            onChange={(prefix) => {
              session.setSplitPrefix(prefix);
            }}
          />
        )}
      </div>

      {result.ok && (
        <section className="ipc-card ipc-result" aria-labelledby={`${id}-title`}>
          <div className="ipc-card-head">
            <h2 id={`${id}-title`}>
              {s.summary(
                formatCount(result.total, locale),
                result.prefix,
                formatSize(bits - result.prefix, locale),
              )}
            </h2>
            <CopyAllButton values={result.subnets.map(String)} />
          </div>
          {result.total > BigInt(SPLIT_LIMIT) && (
            <p className="ipc-note">
              {s.shownOf(formatCount(SPLIT_LIMIT, locale), formatCount(result.total, locale))}
            </p>
          )}
          <NetworkList networks={result.subnets} />
        </section>
      )}
    </>
  );
}

export function RangePanel({
  session,
  state,
}: {
  readonly session: IpSession;
  readonly state: IpState['range'];
}): React.JSX.Element {
  const t = texts[useLocale()];
  const s = t.range;
  const id = useId();
  const { result } = state;
  return (
    <>
      <div className="ipc-card ipc-form ipc-pair">
        <Field
          label={s.start}
          value={state.start}
          onChange={(value) => {
            session.setRangeStart(value);
          }}
        />
        <Field
          label={s.end}
          value={state.end}
          onChange={(value) => {
            session.setRangeEnd(value);
          }}
        />
        {!result.ok && (
          <p className="ipc-error ipc-pair-error">
            <Icon name="alert" size={16} />
            {t.errors[result.error]}
          </p>
        )}
      </div>
      {result.ok && (
        <section className="ipc-card ipc-result" aria-labelledby={`${id}-title`}>
          <div className="ipc-card-head">
            <h2 id={`${id}-title`}>{s.summary(result.cidrs.length)}</h2>
            <CopyAllButton values={result.cidrs.map(String)} />
          </div>
          <NetworkList networks={result.cidrs} />
        </section>
      )}
    </>
  );
}

export function ConvertPanel({
  session,
  state,
}: {
  readonly session: IpSession;
  readonly state: IpState['convert'];
}): React.JSX.Element {
  const t = texts[useLocale()];
  const s = t.convert;
  const { result } = state;
  let rows: ValueRow[] = [];
  if (result.ok) {
    const { ip } = result;
    const inside = ip.mappedIpv4();
    const kind = ipKindOf(ip);
    rows = [
      { label: ip.version === 4 ? s.ipv4 : s.ipv6, value: ip.toString() },
      ...(ip.version === 6 ? [{ label: s.expanded, value: ip.toExpanded() }] : []),
      ...(inside === undefined ? [] : [{ label: s.inside, value: inside.toString() }]),
      { label: s.decimal, value: ip.toDecimal() },
      { label: s.hex, value: ip.toHex() },
      { label: s.binary, value: ip.toBinary() },
      ...(ip.version === 4
        ? [
            { label: s.mapped, value: ip.toMapped().toString() },
            { label: s.mappedFull, value: ip.toMapped().toExpanded() },
          ]
        : []),
      { label: s.reverse, value: ip.toReverseDns() },
      { label: s.kind, value: t.kinds[kind.kind], code: false },
    ];
  }
  return (
    <>
      <div className="ipc-card ipc-form">
        <Field
          label={s.field}
          value={state.input}
          hint={s.hint}
          error={result.ok ? undefined : t.errors[result.error]}
          onChange={(value) => {
            session.setConvertInput(value);
          }}
        />
      </div>
      {result.ok && (
        <section className="ipc-card ipc-result" aria-label={s.field}>
          <Values rows={rows} label={s.field} />
        </section>
      )}
    </>
  );
}

export function ContainsPanel({
  session,
  state,
}: {
  readonly session: IpSession;
  readonly state: IpState['contains'];
}): React.JSX.Element {
  const t = texts[useLocale()];
  const s = t.contains;
  const { result } = state;
  return (
    <>
      <div className="ipc-card ipc-form ipc-pair">
        <Field
          label={s.address}
          value={state.address}
          onChange={(value) => {
            session.setContainsAddress(value);
          }}
        />
        <Field
          label={s.network}
          value={state.network}
          hint={s.networkHint}
          onChange={(value) => {
            session.setContainsNetwork(value);
          }}
        />
        {!result.ok && (
          <p className="ipc-error ipc-pair-error">
            <Icon name="alert" size={16} />
            {t.errors[result.error]}
          </p>
        )}
      </div>
      {result.ok && (
        <div className={`ipc-verdict ${result.inside ? 'is-ok' : 'is-bad'}`}>
          <Icon name={result.inside ? 'check' : 'close'} size={22} />
          <p>
            <strong>
              {(result.inside ? s.yes : s.no)(result.ip.toString(), result.network.toString())}
            </strong>
            <span>
              {result.ip.version === result.network.version
                ? s.spans(result.network.network.toString(), result.network.last.toString())
                : s.otherVersion}
            </span>
          </p>
        </div>
      )}
    </>
  );
}
