import { useId, useState, type ReactNode } from 'react';

import type { Locale } from '../../app/i18n/Locale';
import { useLocale } from '../../app/i18n/LocaleContext';
import { ContactContent } from '../../engines/qr/ContactContent';
import type { ScannedContent, ScannedUrl } from '../../engines/qr/ContentAnalyzer';
import { EventContent, ICS_PRODUCT_ID } from '../../engines/qr/EventContent';
import type { ContentKind } from '../../engines/qr/QrContent';
import type { CodeBox } from '../../engines/qr/QrFinder';
import { Icon } from '../../ui/icons';
import { saveFile } from '../../ui/saveFile';
import { formOfScanned, type ContentForms } from './contentForms';
import { warningText } from './messages';
import type { ReadItem } from './QrReaderSession';
import { shown, summaryOf } from './readHelpers';
import { KIND_ICONS, texts, type QrTexts } from './texts';

/** Beyond this, a long link is cut, with "Show all" (spec § 2.3). */
const LONG_TEXT = 2000;

export interface ResultActions {
  /** Copies a text and announces it. */
  readonly copy: (text: string, announcement?: string) => void;
  /** "Edit and recreate" (A13): opens Create with the fields of the code. */
  readonly recreate: (kind: ContentKind, change: Partial<ContentForms>) => void;
}

export function TypeBadge({ kind }: { readonly kind: ScannedContent['kind'] }): React.JSX.Element {
  const t = texts[useLocale()];
  return (
    <span className="qr-type-badge">
      <Icon name={KIND_ICONS[kind]} size={16} />
      {t.kinds[kind]}
    </span>
  );
}

interface ThumbProps {
  readonly url: string | undefined;
  readonly image: { readonly width: number; readonly height: number } | undefined;
  readonly box: CodeBox | undefined;
}

/** The part of the image around the code found, framed in yellow (mockup, screen 2). */
export function ReadThumb({ url, image, box }: ThumbProps): React.JSX.Element {
  if (url === undefined || image === undefined || box === undefined) {
    return <span className="qr-read-thumb is-empty" aria-hidden="true" />;
  }
  const side = Math.max(box.width, box.height) * 1.6;
  const x = box.x + box.width / 2 - side / 2;
  const y = box.y + box.height / 2 - side / 2;
  return (
    <span className="qr-read-thumb" aria-hidden="true">
      <svg viewBox={`${String(x)} ${String(y)} ${String(side)} ${String(side)}`}>
        <image href={url} width={image.width} height={image.height} />
        <rect
          className="qr-thumb-frame"
          x={box.x}
          y={box.y}
          width={box.width}
          height={box.height}
          strokeWidth={side / 30}
        />
      </svg>
    </span>
  );
}

/** The full result of one code: its content, field by field, and what can be done with it. */
export function ScanDetail({
  scanned,
  actions,
}: {
  readonly scanned: ScannedContent;
  readonly actions: ResultActions;
}): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const recreate = (
    <button
      type="button"
      className="qr-recreate"
      onClick={() => {
        const { kind, change } = formOfScanned(scanned);
        actions.recreate(kind, change);
      }}
    >
      <Icon name="edit" size={16} />
      {t.read.recreate}
    </button>
  );
  switch (scanned.kind) {
    case 'url':
      return <UrlDetail scanned={scanned} actions={actions} recreate={recreate} />;
    case 'text':
      return <TextDetail raw={scanned.raw} actions={actions} recreate={recreate} />;
    case 'geo':
      return (
        <>
          <TextDetail raw={scanned.raw} actions={actions} recreate={recreate} />
          <FieldList
            actions={actions}
            rows={[
              { label: t.fields.latitude, value: String(scanned.latitude) },
              { label: t.fields.longitude, value: String(scanned.longitude) },
              { label: t.fields.place, value: scanned.query },
            ]}
          />
        </>
      );
    case 'wifi':
      return <WifiDetail content={scanned.content} actions={actions} recreate={recreate} />;
    case 'contact':
      return <ContactDetail content={scanned.content} actions={actions} recreate={recreate} />;
    case 'event':
      return <EventDetail content={scanned.content} actions={actions} recreate={recreate} />;
    case 'email':
      return (
        <>
          <FieldList
            actions={actions}
            rows={[
              { label: t.form.emailAddress, value: scanned.content.address },
              { label: t.form.subject, value: scanned.content.subject },
              { label: t.form.body, value: scanned.content.body },
            ]}
          />
          <div className="qr-read-actions">{recreate}</div>
        </>
      );
    case 'sms':
      return (
        <>
          <FieldList
            actions={actions}
            rows={[
              { label: t.form.number, value: scanned.content.number },
              { label: t.form.message, value: scanned.content.message },
            ]}
          />
          <div className="qr-read-actions">{recreate}</div>
        </>
      );
    case 'phone':
      return (
        <>
          <FieldList
            actions={actions}
            rows={[{ label: t.form.number, value: scanned.content.number }]}
          />
          <div className="qr-read-actions">{recreate}</div>
        </>
      );
  }
}

interface DetailProps {
  readonly actions: ResultActions;
  readonly recreate: ReactNode;
}

/** A long text, cut with "Show all"; `mark` highlights the site of a link. */
function ReadValue({
  text,
  mark,
}: {
  readonly text: string;
  readonly mark?: string | undefined;
}): React.JSX.Element {
  const t = texts[useLocale()].read;
  const [all, setAll] = useState(false);
  const cut = !all && text.length > LONG_TEXT;
  const value = cut ? `${text.slice(0, LONG_TEXT)}…` : text;
  const at = mark === undefined || mark === '' ? -1 : value.indexOf(mark);
  return (
    <>
      <p className="qr-read-value">
        {at < 0 ? (
          value
        ) : (
          <>
            {value.slice(0, at)}
            <mark>{mark}</mark>
            {value.slice(at + (mark?.length ?? 0))}
          </>
        )}
      </p>
      {cut && (
        <button
          type="button"
          className="qr-text-button qr-show-all"
          onClick={() => {
            setAll(true);
          }}
        >
          {t.showAll}
        </button>
      )}
    </>
  );
}

function TextDetail({
  raw,
  actions,
  recreate,
}: DetailProps & { readonly raw: string }): React.JSX.Element {
  const t = texts[useLocale()].read;
  return (
    <>
      <div className="qr-read-content">
        <h3>{t.contentRead}</h3>
        <ReadValue text={shown(raw)} />
      </div>
      <div className="qr-read-actions">
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => {
            actions.copy(raw);
          }}
        >
          <Icon name="copy" size={18} />
          {t.copy}
        </button>
        {recreate}
      </div>
    </>
  );
}

/** A link read (spec § 2.3): shown in full, warnings above, opened only by its button. */
function UrlDetail({
  scanned,
  actions,
  recreate,
}: DetailProps & { readonly scanned: ScannedUrl }): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale].read;
  const { report } = scanned;
  const web = report.scheme === 'http' || report.scheme === 'https';
  return (
    <>
      {report.warnings.length > 0 && (
        <div className="qr-read-warn">
          <span className="qr-read-warn-dot" aria-hidden="true">
            !
          </span>
          <ul className="qr-warnings">
            {report.warnings.map((warning) => {
              const { title, detail } = warningText(warning, report.host, locale);
              return (
                <li key={warning}>
                  <strong>{title}</strong>
                  {detail}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <div className="qr-read-content">
        <h3>{t.contentRead}</h3>
        <ReadValue text={shown(scanned.raw)} mark={report.host === '' ? undefined : report.host} />
        {web && report.host !== '' && (
          <dl className="qr-read-facts">
            <dt>{t.site}</dt>
            <dd>{report.host}</dd>
            {report.asciiHost !== report.host && (
              <>
                <dt>{t.realAddress}</dt>
                <dd>{report.asciiHost}</dd>
              </>
            )}
            <dt>{t.connection}</dt>
            <dd>{report.scheme === 'https' ? t.encrypted : t.notEncrypted}</dd>
          </dl>
        )}
      </div>
      <div className="qr-read-actions">
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => {
            actions.copy(scanned.raw);
          }}
        >
          <Icon name="copy" size={18} />
          {t.copy}
        </button>
        {report.linkable && report.href !== undefined && (
          <a
            className="btn btn-ghost btn-small"
            href={report.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Icon name="external" size={18} />
            {t.open}
          </a>
        )}
        {recreate}
      </div>
    </>
  );
}

interface Row {
  readonly label: string;
  readonly value: string;
  readonly secret?: boolean;
}

/** One line per field, each one copied on its own (mockup, screens 7 and 8). */
function FieldList({
  rows,
  actions,
}: {
  readonly rows: readonly Row[];
  readonly actions: ResultActions;
}): React.JSX.Element {
  const t = texts[useLocale()].fields;
  return (
    <dl className="qr-field-list">
      {rows
        .filter(({ value }) => value !== '')
        .map((row) => (
          <div key={row.label} className="qr-field-row">
            <dt>{row.label}</dt>
            {row.secret === true ? (
              <SecretValue value={row.value} />
            ) : (
              <>
                <dd>{shown(row.value)}</dd>
                <dd className="qr-row-actions">
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={t.copyOf(row.label)}
                    onClick={() => {
                      actions.copy(row.value);
                    }}
                  >
                    <Icon name="copy" size={18} />
                  </button>
                </dd>
              </>
            )}
          </div>
        ))}
    </dl>
  );
}

/** A Wi-Fi password, hidden until "Show" (spec A11). */
function SecretValue({ value }: { readonly value: string }): React.JSX.Element {
  const t = texts[useLocale()].form;
  const [visible, setVisible] = useState(false);
  return (
    <>
      <dd className={visible ? undefined : 'qr-secret'}>
        {visible ? shown(value) : '•'.repeat(Math.min(16, Math.max(8, value.length)))}
      </dd>
      <dd className="qr-row-actions">
        <button
          type="button"
          className="qr-text-button"
          aria-pressed={visible}
          aria-label={t.showPassword}
          onClick={() => {
            setVisible(!visible);
          }}
        >
          <Icon name="eye" size={16} />
          {visible ? t.hide : t.show}
        </button>
      </dd>
    </>
  );
}

function WifiDetail({
  content,
  actions,
  recreate,
}: DetailProps & {
  readonly content: Extract<ScannedContent, { kind: 'wifi' }>['content'];
}): React.JSX.Element {
  const t = texts[useLocale()];
  const security = content.security === 'none' ? t.form.securityNone : content.security;
  return (
    <>
      <FieldList
        actions={actions}
        rows={[
          { label: t.fields.network, value: content.ssid },
          { label: t.fields.security, value: security },
          { label: t.fields.password, value: content.password, secret: true },
          { label: t.fields.hidden, value: content.hidden ? t.fields.yes : t.fields.no },
        ]}
      />
      <div className="qr-read-actions">
        {content.password !== '' && (
          <button
            type="button"
            className="btn btn-accent"
            onClick={() => {
              actions.copy(content.password, t.fields.passwordCopied);
            }}
          >
            <Icon name="copy" size={18} />
            {t.fields.copyPassword}
          </button>
        )}
        {recreate}
      </div>
    </>
  );
}

function contactRows(content: ContactContent, t: QrTexts): Row[] {
  const f = content.fields;
  return [
    {
      label: t.fields.name,
      value: [f.firstName, f.lastName].filter((part) => part !== '').join(' '),
    },
    { label: t.form.organization, value: f.organization },
    { label: t.form.jobTitle, value: f.title },
    { label: t.form.mobilePhone, value: f.mobilePhone },
    { label: t.form.workPhone, value: f.workPhone },
    { label: t.form.email, value: f.email },
    { label: t.form.website, value: f.website },
    { label: t.form.address, value: f.address },
    { label: t.form.note, value: f.note },
  ];
}

/** A contact read: only the fields the saved file keeps are shown (spec A12). */
function ContactDetail({
  content,
  actions,
  recreate,
}: DetailProps & { readonly content: ContactContent }): React.JSX.Element {
  const t = texts[useLocale()];
  const { content: kept, dropped } = ContactContent.fromScanned(content);
  const rows = contactRows(kept, t);
  const droppedNames = dropped.map((field) => t.form[field]).join(', ');
  return (
    <>
      <FieldList actions={actions} rows={rows} />
      {dropped.length > 0 && (
        <p className="qr-note">{t.fields.dropped(dropped.length, droppedNames)}</p>
      )}
      <div className="qr-read-actions">
        <button
          type="button"
          className="btn btn-accent"
          onClick={() => {
            saveFile(new TextEncoder().encode(kept.toVcfFile()), t.fields.vcfName, 'text/vcard');
          }}
        >
          <Icon name="download" size={18} />
          {t.fields.saveVcf}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            actions.copy(
              rows
                .filter(({ value }) => value !== '')
                .map(({ label, value }) => `${label} : ${value}`)
                .join('\n'),
            );
          }}
        >
          <Icon name="copy" size={18} />
          {t.fields.copyAll}
        </button>
        {recreate}
      </div>
    </>
  );
}

function dateText(date: Date | undefined, allDay: boolean, locale: Locale): string {
  if (date === undefined || Number.isNaN(date.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'full',
    ...(allDay ? {} : { timeStyle: 'short' }),
  }).format(date);
}

/** An event read, saved as an .ics file rewritten by Zap (spec A12). */
function EventDetail({
  content,
  actions,
  recreate,
}: DetailProps & { readonly content: EventContent }): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const saved = EventContent.fromScanned(content);
  const endAdded = content.end === undefined && saved.end !== undefined;
  return (
    <>
      <FieldList
        actions={actions}
        rows={[
          { label: t.form.title, value: content.title },
          { label: t.form.start, value: dateText(content.start, content.allDay, locale) },
          { label: t.form.end, value: dateText(content.end, content.allDay, locale) },
          { label: t.form.location, value: content.location },
          { label: t.form.description, value: content.description },
        ]}
      />
      {endAdded && (
        <p className="qr-note">{content.allDay ? t.fields.endAddedDay : t.fields.endAdded}</p>
      )}
      <div className="qr-read-actions">
        <button
          type="button"
          className="btn btn-accent"
          onClick={() => {
            const ics = saved.toIcsFile({
              uid: crypto.randomUUID(),
              stamp: new Date(),
              productId: ICS_PRODUCT_ID,
            });
            saveFile(new TextEncoder().encode(ics), t.fields.icsName, 'text/calendar');
          }}
        >
          <Icon name="download" size={18} />
          {t.fields.saveIcs}
        </button>
        {recreate}
      </div>
    </>
  );
}

interface CodeListProps {
  readonly items: readonly ReadItem[];
  readonly current: number;
  readonly onSelect: (index: number) => void;
  readonly actions: ResultActions;
}

/** A14: every code of the image, numbered like the spots on the photo. */
export function CodeList({ items, current, onSelect, actions }: CodeListProps): React.JSX.Element {
  const t = texts[useLocale()];
  const listId = useId();
  return (
    <ol className="qr-code-list" id={listId}>
      {items.map(({ scanned }, index) => {
        const url = scanned.kind === 'url' ? scanned.report : undefined;
        // Straight to the site only for a clean link; any warning goes through the details.
        const openable =
          url?.linkable === true && url.href !== undefined && url.warnings.length === 0;
        return (
          <li
            key={index}
            className={index === current ? 'qr-code-item is-current' : 'qr-code-item'}
          >
            <span className="qr-code-number">{index + 1}</span>
            <div className="qr-code-item-body">
              <div className="qr-code-item-head">
                <TypeBadge kind={scanned.kind} />
              </div>
              <p className="qr-code-item-value">{summaryOf(scanned, t)}</p>
              <div className="qr-code-item-actions">
                {scanned.kind === 'wifi' && scanned.content.password !== '' ? (
                  <button
                    type="button"
                    className="qr-text-button"
                    onClick={() => {
                      actions.copy(scanned.content.password, t.fields.passwordCopied);
                    }}
                  >
                    <Icon name="copy" size={16} />
                    {t.fields.copyPassword}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="qr-text-button"
                    onClick={() => {
                      actions.copy(scanned.raw);
                    }}
                  >
                    <Icon name="copy" size={16} />
                    {t.read.copy}
                  </button>
                )}
                {openable ? (
                  <a
                    className="qr-text-button"
                    href={url.href}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Icon name="external" size={16} />
                    {t.read.open}
                  </a>
                ) : (
                  scanned.kind !== 'text' && (
                    <button
                      type="button"
                      className="qr-text-button"
                      aria-pressed={index === current}
                      onClick={() => {
                        onSelect(index);
                      }}
                    >
                      <Icon name="eye" size={16} />
                      {t.read.details}
                    </button>
                  )
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

interface SpotsProps {
  readonly url: string | undefined;
  readonly image: { readonly width: number; readonly height: number };
  readonly items: readonly ReadItem[];
  readonly current: number;
}

/** The image read, each code framed and numbered (mockup, screen 6). */
export function ReadPhoto({ url, image, items, current }: SpotsProps): React.JSX.Element {
  const t = texts[useLocale()].read;
  const unit = Math.max(image.width, image.height) / 100;
  return (
    <svg
      className="qr-read-photo"
      viewBox={`0 0 ${String(image.width)} ${String(image.height)}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={t.spots(String(items.length))}
    >
      {url !== undefined && <image href={url} width={image.width} height={image.height} />}
      {items.map(({ box }, index) =>
        box === undefined ? null : (
          <g key={index} className={index === current ? 'qr-spot is-current' : 'qr-spot'}>
            <rect
              x={box.x - unit}
              y={box.y - unit}
              width={box.width + 2 * unit}
              height={box.height + 2 * unit}
              rx={unit}
              strokeWidth={unit * 0.9}
            />
            <circle cx={box.x - unit} cy={box.y - unit} r={unit * 3.4} strokeWidth={unit * 0.5} />
            <text
              x={box.x - unit}
              y={box.y - unit}
              fontSize={unit * 3.8}
              dy="0.35em"
              textAnchor="middle"
            >
              {index + 1}
            </text>
          </g>
        ),
      )}
    </svg>
  );
}
