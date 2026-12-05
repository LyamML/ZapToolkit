import { useLocale } from '../../app/i18n/LocaleContext';
import { QrError } from '../../engines/qr/QrError';
import type { QrLimits } from '../../engines/qr/QrLimits';
import { Icon } from '../../ui/icons';
import { messageFor } from './messages';
import type { CreatorState, QrCreatorSession } from './QrCreatorSession';
import type { Exports } from './useExports';
import { texts, type QrTexts } from './texts';

/** Alternative text: the content, cut at 100 characters; never a Wi-Fi password (spec § 3). */
const ALT_MAX = 100;
const LINK = /^https?:\/\//i;

function altText(state: CreatorState, text: string, t: QrTexts['preview']): string {
  const base =
    state.kind === 'wifi'
      ? t.altWifi(state.forms.wifi.ssid)
      : t.alt(text.length > ALT_MAX ? `${text.slice(0, ALT_MAX)}…` : text);
  return state.logoName === undefined ? base : `${base}${t.altLogo}`;
}

function outcomeText(state: CreatorState, text: string, t: QrTexts['preview']): string {
  switch (state.kind) {
    case 'text':
      return LINK.test(text.trim()) ? t.outcome.link : t.outcome.text;
    case 'wifi':
      return t.outcome.wifi(state.forms.wifi.ssid);
    default:
      return t.outcome[state.kind];
  }
}

interface QrStageProps {
  readonly state: CreatorState;
  readonly session: QrCreatorSession;
  readonly limits: QrLimits;
  readonly exports: Exports;
  /** On a phone: a smaller code, and only the headline of the read-back. */
  readonly compact: boolean;
}

/** The code in the middle, and below it whether it reads back (spec points 3 to 6). */
export function QrStage({
  state,
  session,
  limits,
  exports,
  compact,
}: QrStageProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale].preview;
  const { outcome, check } = state;
  const ready = outcome.status === 'ready';
  const problem =
    outcome.status === 'too-long'
      ? messageFor(
          new QrError('content-too-long', 'Too long', {
            bytes: outcome.bytes,
            maxBytes: outcome.maxBytes,
          }),
          limits,
          locale,
        )
      : outcome.status === 'invalid' && outcome.issues.some(({ code }) => code !== 'required')
        ? t.invalid
        : undefined;

  return (
    <section className="qr-stage" aria-label={t.title}>
      <div className={ready ? 'qr-card' : 'qr-card is-empty'}>
        {ready ? (
          <img
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(outcome.svg)}`}
            alt={altText(state, outcome.text, t)}
          />
        ) : (
          <Icon name="qr" size={compact ? 40 : 64} strokeWidth={1.4} />
        )}
      </div>
      <div role="status" className="qr-check-status">
        {problem !== undefined && <p className="qr-stage-problem">{problem}</p>}
        {exports.tooSmall ? (
          <p className="qr-note">
            {t.tooSmall(new Intl.NumberFormat(locale).format(state.minPngSide ?? 0))}
          </p>
        ) : (
          ready &&
          check !== undefined && (
            <CheckNote state={state} session={session} t={t} compact={compact} />
          )
        )}
        {ready && outcome.dense && <p className="qr-note">{t.dense}</p>}
        {exports.status !== '' && <span className="visually-hidden">{exports.status}</span>}
      </div>
      {exports.error !== '' && (
        <p className="field-error" role="alert">
          {exports.error}
        </p>
      )}
    </section>
  );
}

interface CheckNoteProps {
  readonly state: CreatorState;
  readonly session: QrCreatorSession;
  readonly t: QrTexts['preview'];
  readonly compact: boolean;
}

/** "Read successfully", or what stops the code from reading, with a one-click fix (A6). */
function CheckNote({ state, session, t, compact }: CheckNoteProps): React.JSX.Element | null {
  const { check, outcome } = state;
  if (check === undefined || outcome.status !== 'ready') {
    return null;
  }
  switch (check.status) {
    case 'pending':
      return <p className="qr-read-pending">{t.pending}</p>;
    case 'verified':
      return compact ? (
        <p className="qr-read-pill">
          <span className="qr-read-ok-dot">
            <Icon name="check" size={12} strokeWidth={2.5} />
          </span>
          {t.verified}
        </p>
      ) : (
        <p className="qr-read-ok">
          <span className="qr-read-ok-dot">
            <Icon name="check" size={14} strokeWidth={2.5} />
          </span>
          <span className="qr-read-text">
            <strong>{t.verified}</strong>
            {outcomeText(state, outcome.text, t)}
          </span>
        </p>
      );
    case 'unverified':
      return (
        <div className="qr-read-warn">
          <span className="qr-read-warn-dot" aria-hidden="true">
            !
          </span>
          <span className="qr-read-text">
            <strong>{t.unverified}</strong>
            {check.cause !== undefined && t.causes[check.cause]}
            {check.fix !== undefined && (
              <button
                type="button"
                className="btn btn-ink btn-small"
                onClick={() => {
                  if (check.fix !== undefined) {
                    session.applyFix(check.fix);
                  }
                }}
              >
                {t.fixes[check.fix]}
              </button>
            )}
          </span>
        </div>
      );
    case 'unchecked':
      return (
        <div className="qr-read-warn">
          <span className="qr-read-warn-dot" aria-hidden="true">
            !
          </span>
          <span className="qr-read-text">
            <strong>{t.unchecked}</strong>
          </span>
        </div>
      );
  }
}
