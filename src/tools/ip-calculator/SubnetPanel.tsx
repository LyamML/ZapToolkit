import { useId } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { IpAddress } from '../../engines/ip/IpAddress';
import type { IpNetwork } from '../../engines/ip/IpNetwork';
import { formatCount, formatSize } from './format';
import type { IpSession, IpState } from './IpSession';
import { texts } from './texts';
import { Field, Values, type ValueRow } from './Values';

type Texts = (typeof texts)['en'];

/** The rows of a network: what it is, its ends, its hosts, its mask, its type. */
function rowsOf(
  result: Extract<IpState['subnet']['result'], { ok: true }>,
  locale: string,
  t: Texts,
): ValueRow[] {
  const { network, kind, ipClass } = result;
  const s = t.subnet;
  const v4 = network.version === 4;
  const hostBits = network.address.bits - network.prefix;
  const broadcast = network.broadcast;
  const rows: (ValueRow | false)[] = [
    { label: s.cidr, value: network.toString() },
    { label: s.mask, value: network.mask.toString() },
    v4 && { label: s.wildcard, value: network.wildcard.toString() },
    { label: s.networkAddress, value: network.network.toString() },
    broadcast !== undefined && { label: s.broadcast, value: broadcast.toString() },
    { label: v4 ? s.firstHost : s.firstAddress, value: network.firstHost.toString() },
    { label: v4 ? s.lastHost : s.lastAddress, value: network.lastHost.toString() },
    v4 && { label: s.hosts, value: formatCount(network.hostCount, locale) },
    { label: s.total, value: formatSize(hostBits, locale) },
    {
      label: s.kind,
      value:
        kind.block === undefined || kind.rfc === undefined
          ? t.kinds[kind.kind]
          : s.kindValue(t.kinds[kind.kind], kind.rfc, kind.block.toString()),
      code: false,
    },
    ipClass !== undefined && { label: s.ipClass, value: s.classValue(ipClass), code: false },
  ];
  return rows.filter((row): row is ValueRow => row !== false);
}

/** The bits of an address, the network part apart from the host part. */
function Bits({
  address,
  prefix,
  label,
}: {
  readonly address: IpAddress;
  readonly prefix: number;
  readonly label: string;
}): React.JSX.Element {
  const binary = address.toBinary();
  const parts: { net: boolean; text: string }[] = [];
  let bit = 0;
  for (const char of binary) {
    const net = /[01]/.test(char) ? bit < prefix : (parts.at(-1)?.net ?? true);
    if (/[01]/.test(char)) bit += 1;
    const last = parts.at(-1);
    if (last?.net === net) last.text += char;
    else parts.push({ net, text: char });
  }
  return (
    <div className="ipc-bits-row">
      <dt>{label}</dt>
      <dd className="ipc-bits">
        {parts.map((part, index) => (
          <span key={index} className={part.net ? 'ipc-bit-net' : 'ipc-bit-host'}>
            {part.text}
          </span>
        ))}
      </dd>
    </div>
  );
}

function BinaryView({ network, t }: { readonly network: IpNetwork; readonly t: Texts }) {
  const id = useId();
  const s = t.subnet;
  return (
    <section className="ipc-card ipc-binary" aria-labelledby={`${id}-title`}>
      <div className="ipc-card-head">
        <h2 id={`${id}-title`}>{s.binary}</h2>
        <p className="ipc-legend">
          <span className="ipc-bit-net">{s.networkBits(network.prefix)}</span>
          <span className="ipc-bit-host">{s.hostBits(network.address.bits - network.prefix)}</span>
        </p>
      </div>
      <dl>
        <Bits address={network.address} prefix={network.prefix} label={s.binaryAddress} />
        <Bits address={network.mask} prefix={network.prefix} label={s.binaryMask} />
      </dl>
    </section>
  );
}

/** An address and its prefix: the network, its hosts, its mask, its type, its bits. */
export function SubnetPanel({
  session,
  state,
}: {
  readonly session: IpSession;
  readonly state: IpState['subnet'];
}): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const s = t.subnet;
  const id = useId();
  const { result } = state;
  const network = result.ok ? result.network : undefined;
  return (
    <>
      <div className="ipc-card ipc-form">
        <Field
          label={s.field}
          value={state.input}
          hint={s.hint}
          error={result.ok ? undefined : t.errors[result.error]}
          onChange={(value) => {
            session.setSubnetInput(value);
          }}
        />
        {network !== undefined && (
          <div className="ipc-field">
            <div className="ipc-field-head">
              <label htmlFor={`${id}-prefix`}>{s.prefix}</label>
              <output className="ipc-prefix-value" htmlFor={`${id}-prefix`}>
                /{network.prefix}
              </output>
            </div>
            <input
              id={`${id}-prefix`}
              className="ipc-range"
              type="range"
              min={0}
              max={network.address.bits}
              value={network.prefix}
              style={
                {
                  '--ipc-fill': `${String((network.prefix / network.address.bits) * 100)}%`,
                } as React.CSSProperties
              }
              onChange={(event) => {
                session.setSubnetPrefix(Number(event.target.value));
              }}
            />
          </div>
        )}
      </div>

      {result.ok && network !== undefined && (
        <>
          <section className="ipc-card ipc-result" aria-labelledby={`${id}-title`}>
            <div className="ipc-card-head">
              <h2 id={`${id}-title`}>{s.title}</h2>
            </div>
            {network.address.value !== network.network.value && (
              <p className="ipc-note">{s.hostOf(network.address.toString(), network.toString())}</p>
            )}
            <Values rows={rowsOf(result, locale, t)} label={s.title} />
            {network.broadcast === undefined && (
              <p className="ipc-note">{network.version === 4 ? s.noBroadcast4 : s.noBroadcast6}</p>
            )}
          </section>
          <BinaryView network={network} t={t} />
        </>
      )}
    </>
  );
}
