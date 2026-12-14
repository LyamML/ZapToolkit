import { useEffect, useId, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { highlightLines, type TokenKind } from '../../engines/json/JsonHighlighter';
import {
  REGISTERED_CLAIMS,
  TIME_CLAIMS,
  audiencesOf,
  isTimeClaim,
  lifetimeOf,
  timeOf,
  timeStatus,
} from '../../engines/jwt/JwtClaims';
import type { DecodedJwt, JsonObject, JwtPart } from '../../engines/jwt/JwtDecoder';
import { keyKindOf, type SecretEncoding } from '../../engines/jwt/JwtVerifier';
import { Icon, type IconName } from '../../ui/icons';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useStore } from '../../ui/store';
import { JWT_ID } from './definition';
import { EXAMPLE_SECRET, EXAMPLE_TOKEN } from './example';
import type { JwtSession } from './JwtSession';
import { problemText, texts } from './texts';
import { dateTime, duration, relativeTime } from './timeText';

/** What the tool needs of `navigator.clipboard`. */
export interface ClipboardAccess {
  writeText(text: string): Promise<void>;
  readText?(): Promise<string>;
}

export interface JwtProps {
  readonly session: JwtSession;
  readonly clipboard: ClipboardAccess | undefined;
}

type Texts = (typeof texts)['en'];

/** How long "Copied" stays on a button. */
const COPIED_MS = 2000;

/** The validity is read again every 15 seconds: « in 2 minutes » keeps true. */
const TICK_MS = 15_000;

const TOKEN_CLASS: Readonly<Record<TokenKind, string>> = {
  key: 'json-k',
  string: 'json-s',
  number: 'json-n',
  literal: 'json-l',
  punct: 'json-p',
  plain: '',
};

/** A repeated message gets a no-break space, or loses it, so screen readers read it again. */
function nextStatus(previous: string, message: string): string {
  return previous === message ? `${message}\u00a0` : message;
}

/** JSON indented by two spaces when it parses, as written otherwise. */
function pretty(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

/** A JSON text in colours, drawn as text nodes only. */
function JsonView({ text, label }: { readonly text: string; readonly label: string }) {
  return (
    <pre className="jwt-json" aria-label={label}>
      <code>
        {highlightLines(text).map((line, row) => (
          <span key={row} className="jwt-json-line">
            {line.map((token, index) =>
              token.kind === 'plain' ? (
                token.text
              ) : (
                <span key={index} className={TOKEN_CLASS[token.kind]}>
                  {token.text}
                </span>
              ),
            )}
            {'\n'}
          </span>
        ))}
      </code>
    </pre>
  );
}

/** The value of a claim, written for people: a date for times, a list for audiences. */
function claimValue(
  name: string,
  payload: JsonObject,
  now: number,
  locale: string,
  t: Texts,
): string {
  const value = payload[name];
  if (isTimeClaim(name)) {
    const time = timeOf(value);
    return time === undefined
      ? `${JSON.stringify(value)} (${t.notANumber})`
      : `${dateTime(time, locale)} · ${relativeTime(time, now, locale)}`;
  }
  if (name === 'aud') return audiencesOf(payload).join(', ');
  return typeof value === 'string' ? value : JSON.stringify(value);
}

function Validity({
  payload,
  now,
  locale,
  t,
}: {
  readonly payload: JsonObject;
  readonly now: number;
  readonly locale: string;
  readonly t: Texts;
}): React.JSX.Element {
  const status = timeStatus(payload, now);
  let tone: 'ok' | 'bad' | 'warn';
  let icon: IconName;
  let text: string;
  switch (status.state) {
    case 'expired':
      tone = 'bad';
      icon = 'clock';
      text = t.validity.expired(relativeTime(status.since, now, locale));
      break;
    case 'not-yet':
      tone = 'warn';
      icon = 'clock';
      text = t.validity['not-yet'](relativeTime(status.from, now, locale));
      break;
    case 'unreadable':
      tone = 'warn';
      icon = 'alert';
      text = t.validity.unreadable(status.claim);
      break;
    case 'valid':
      tone = 'ok';
      icon = 'check';
      text =
        status.until === undefined
          ? t.validity.forever
          : t.validity.valid(relativeTime(status.until, now, locale));
  }
  const lifetime = lifetimeOf(payload);
  return (
    <div className={`jwt-validity is-${tone}`}>
      <Icon name={icon} size={20} />
      <p>
        <strong>{text}</strong>
        {lifetime !== undefined && <span>{t.validity.lifetime(duration(lifetime, locale))}</span>}
      </p>
    </div>
  );
}

function Claims({
  payload,
  now,
  locale,
  t,
}: {
  readonly payload: JsonObject;
  readonly now: number;
  readonly locale: string;
  readonly t: Texts;
}): React.JSX.Element | null {
  const names: readonly string[] = [
    ...REGISTERED_CLAIMS,
    ...TIME_CLAIMS.filter((name) => !(REGISTERED_CLAIMS as readonly string[]).includes(name)),
  ].filter((name) => Object.hasOwn(payload, name));
  if (names.length === 0) return null;
  const labels: Readonly<Record<string, string>> = t.claimNames;
  return (
    <dl className="jwt-claims" aria-label={t.claims}>
      {names.map((name) => (
        <div key={name}>
          <dt>
            {labels[name] ?? name} <code>{name}</code>
          </dt>
          <dd>{claimValue(name, payload, now, locale, t)}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The JWT tool: paste a token, read its header, its claims and its validity at once, and
 * check its signature with a secret or a public key. Nothing leaves the page, nothing is kept.
 */
export function Jwt({ session, clipboard }: JwtProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const id = useId();
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState<JwtPart | null>(null);
  const copiedTimer = useRef<number | undefined>(undefined);
  const { decoded, now } = state;

  useEffect(() => {
    const timer = window.setInterval(() => {
      session.tick();
    }, TICK_MS);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(copiedTimer.current);
    };
  }, [session]);

  function copy(text: string, part: JwtPart): void {
    if (clipboard === undefined) return;
    clipboard.writeText(text).then(
      () => {
        setCopied(part);
        setStatus((previous) => nextStatus(previous, t.copiedStatus(t.parts[part])));
        window.clearTimeout(copiedTimer.current);
        copiedTimer.current = window.setTimeout(() => {
          setCopied(null);
        }, COPIED_MS);
      },
      () => undefined,
    );
  }

  const readText = clipboard?.readText?.bind(clipboard);
  const jwt: DecodedJwt | undefined = decoded.ok ? decoded.jwt : undefined;
  const problem = decoded.ok ? '' : problemText(t, decoded.problem);
  const keyKind = keyKindOf(jwt?.alg);

  function copyButton(part: JwtPart, text: string): React.JSX.Element {
    return (
      <button
        type="button"
        className="btn btn-ghost btn-small"
        aria-label={`${copied === part ? t.copied : t.copy} · ${t.parts[part]}`}
        onClick={() => {
          copy(text, part);
        }}
      >
        <Icon name={copied === part ? 'check' : 'copy'} size={16} />
        {copied === part ? t.copied : t.copy}
      </button>
    );
  }

  return (
    <>
      <div className="jwt">
        <ToolBand
          toolId={JWT_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="lock"
          tint="green"
        />
        <p className="visually-hidden" role="status">
          {status}
        </p>
        <div className="jwt-work">
          <div className="jwt-col">
            <section className="jwt-card jwt-input" aria-labelledby={`${id}-token`}>
              <div className="jwt-card-head">
                <h2 id={`${id}-token`}>
                  <label htmlFor={`${id}-field`}>{t.token}</label>
                </h2>
                <div className="jwt-actions">
                  {readText !== undefined && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-small"
                      onClick={() => {
                        readText().then(
                          (text) => {
                            session.setInput(text);
                          },
                          () => undefined,
                        );
                      }}
                    >
                      <Icon name="paste" size={16} />
                      {t.paste}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    onClick={() => {
                      session.setInput(EXAMPLE_TOKEN);
                      session.setKey(EXAMPLE_SECRET);
                    }}
                  >
                    <Icon name="sparkle" size={16} />
                    {t.example}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    disabled={state.input === '' && state.key === ''}
                    onClick={() => {
                      session.clear();
                      document.getElementById(`${id}-field`)?.focus();
                    }}
                  >
                    <Icon name="eraser" size={16} />
                    {t.clear}
                  </button>
                </div>
              </div>
              <textarea
                id={`${id}-field`}
                className="jwt-field"
                rows={5}
                value={state.input}
                placeholder={t.tokenPlaceholder}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="off"
                aria-describedby={`${id}-hint`}
                aria-invalid={problem !== ''}
                onChange={(event) => {
                  session.setInput(event.target.value);
                }}
              />
              {problem === '' ? (
                <p className="jwt-hint" id={`${id}-hint`}>
                  {jwt === undefined ? (
                    t.tokenHint
                  ) : (
                    <span className="jwt-parts">
                      {(['header', 'payload', 'signature'] as const).map((part, index) => (
                        <span key={part} className={`jwt-part jwt-part-${part}`}>
                          {t.parts[part]}{' '}
                          <small>
                            {t.partSize(
                              index === 2
                                ? jwt.signature.length
                                : new TextEncoder().encode(
                                    index === 0 ? jwt.headerText : jwt.payloadText,
                                  ).length,
                            )}
                          </small>
                        </span>
                      ))}
                    </span>
                  )}
                </p>
              ) : (
                <p className="jwt-error" id={`${id}-hint`} role="alert">
                  <Icon name="alert" size={16} />
                  {problem}
                </p>
              )}
            </section>

            {jwt !== undefined && (
              <>
                {jwt.payload !== undefined && (
                  <Validity payload={jwt.payload} now={now} locale={locale} t={t} />
                )}

                <div className="jwt-grid">
                  <section className="jwt-card" aria-labelledby={`${id}-header`}>
                    <div className="jwt-card-head">
                      <h2 id={`${id}-header`}>
                        <i className="jwt-dot jwt-part-header" aria-hidden="true" />
                        {t.parts.header}
                      </h2>
                      {copyButton('header', pretty(jwt.headerText))}
                    </div>
                    <JsonView text={pretty(jwt.headerText)} label={t.parts.header} />
                  </section>

                  <section className="jwt-card jwt-payload" aria-labelledby={`${id}-payload`}>
                    <div className="jwt-card-head">
                      <h2 id={`${id}-payload`}>
                        <i className="jwt-dot jwt-part-payload" aria-hidden="true" />
                        {t.parts.payload}
                      </h2>
                      {copyButton('payload', pretty(jwt.payloadText))}
                    </div>
                    {jwt.payload === undefined && <p className="jwt-note">{t.notJson}</p>}
                    <JsonView text={pretty(jwt.payloadText)} label={t.parts.payload} />
                    {jwt.payload !== undefined && (
                      <Claims payload={jwt.payload} now={now} locale={locale} t={t} />
                    )}
                  </section>
                </div>

                <Signature
                  alg={jwt.alg}
                  keyKind={keyKind}
                  canVerify={session.canVerify}
                  value={state.key}
                  encoding={state.secretEncoding}
                  check={state.check}
                  t={t}
                  onKey={(key) => {
                    session.setKey(key);
                  }}
                  onEncoding={(encoding) => {
                    session.setSecretEncoding(encoding);
                  }}
                />
              </>
            )}
          </div>
        </div>
      </div>
      <div className="jwt-help">
        <ToolHelp steps={t.help.steps} tips={t.help.tips} />
      </div>
    </>
  );
}

function Signature({
  alg,
  keyKind,
  canVerify,
  value,
  encoding,
  check,
  t,
  onKey,
  onEncoding,
}: {
  readonly alg: string | undefined;
  readonly keyKind: 'secret' | 'public' | undefined;
  readonly canVerify: boolean;
  readonly value: string;
  readonly encoding: SecretEncoding;
  readonly check: ReturnType<JwtSession['getState']>['check'];
  readonly t: Texts;
  readonly onKey: (key: string) => void;
  readonly onEncoding: (encoding: SecretEncoding) => void;
}): React.JSX.Element {
  const id = useId();
  let message: string;
  let tone: 'ok' | 'bad' | 'warn' | 'idle' = 'idle';
  if (!canVerify) {
    message = t.noCrypto;
    tone = 'warn';
  } else if (alg === 'none') {
    message = t.verify.unsigned;
    tone = 'bad';
  } else if (keyKind === undefined) {
    message = t.verify.unsupported(alg ?? '—');
    tone = 'warn';
  } else if (check.status === 'done') {
    const result = check.result;
    message =
      result.status === 'unsupported'
        ? t.verify.unsupported(result.alg ?? '—')
        : t.verify[result.status];
    tone =
      result.status === 'valid'
        ? 'ok'
        : result.status === 'invalid' || result.status === 'unsigned'
          ? 'bad'
          : result.status === 'no-key'
            ? 'idle'
            : 'warn';
  } else {
    message = t.verify[check.status];
  }
  const icons = { ok: 'check', bad: 'close', warn: 'alert', idle: 'lock' } as const;

  return (
    <section className="jwt-card jwt-signature" aria-labelledby={`${id}-title`}>
      <div className="jwt-card-head">
        <h2 id={`${id}-title`}>
          <i className="jwt-dot jwt-part-signature" aria-hidden="true" />
          {t.signature}
        </h2>
        <span className="jwt-alg">{alg === undefined ? t.noAlg : t.algorithm(alg)}</span>
      </div>
      {keyKind !== undefined && canVerify && (
        <div className="jwt-key">
          <div className="jwt-key-head">
            <label htmlFor={`${id}-key`}>{keyKind === 'secret' ? t.secret : t.publicKey}</label>
            {keyKind === 'secret' && (
              <div className="jwt-select">
                <label className="visually-hidden" htmlFor={`${id}-encoding`}>
                  {t.secretEncoding}
                </label>
                <select
                  id={`${id}-encoding`}
                  value={encoding}
                  onChange={(event) => {
                    onEncoding(event.target.value as SecretEncoding);
                  }}
                >
                  <option value="text">{t.encodings.text}</option>
                  <option value="base64url">{t.encodings.base64url}</option>
                </select>
                <Icon name="chevron-down" size={16} />
              </div>
            )}
          </div>
          {keyKind === 'secret' ? (
            <input
              id={`${id}-key`}
              className="jwt-field jwt-secret"
              type="text"
              value={value}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              aria-describedby={`${id}-key-hint`}
              onChange={(event) => {
                onKey(event.target.value);
              }}
            />
          ) : (
            <textarea
              id={`${id}-key`}
              className="jwt-field"
              rows={4}
              value={value}
              placeholder={t.keyPlaceholder}
              spellCheck={false}
              autoComplete="off"
              aria-describedby={`${id}-key-hint`}
              onChange={(event) => {
                onKey(event.target.value);
              }}
            />
          )}
          <p className="jwt-hint" id={`${id}-key-hint`}>
            {keyKind === 'secret' ? t.secretHint : t.publicKeyHint}
          </p>
        </div>
      )}
      <p className={`jwt-verdict is-${tone}`} role="status">
        <Icon name={icons[tone]} size={18} />
        {message}
      </p>
    </section>
  );
}
