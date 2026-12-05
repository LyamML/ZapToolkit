import { useId, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { FieldIssue } from '../../engines/qr/FieldIssue';
import type { ContentKind } from '../../engines/qr/QrContent';
import type { WifiSecurity } from '../../engines/qr/WifiContent';
import { Icon } from '../../ui/icons';
import { CONTENT_KINDS, type ContentForms } from './contentForms';
import { Check, MAX_INPUT_CHARS, Segmented, TextField } from './fields';
import { issueMessage } from './messages';
import type { CreatorState, QrCreatorSession } from './QrCreatorSession';
import { TEMPLATE_ICONS, texts, type QrTexts } from './texts';

interface ContentPanelProps {
  readonly state: CreatorState;
  readonly session: QrCreatorSession;
}

/** A form's props: its fields, a setter, and the error of a field once it was touched. */
interface FormProps<K extends ContentKind> {
  readonly form: ContentForms[K];
  readonly set: (change: Partial<ContentForms[K]>) => void;
  readonly error: (field: string) => string | undefined;
  readonly touch: (field: string) => () => void;
  readonly t: QrTexts['form'];
}

/** "Content": what the code holds, as a type and its form (spec A3). */
export function ContentPanel({ state, session }: ContentPanelProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const headingId = useId();
  const typeId = useId();
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const { kind, forms, outcome } = state;
  const issues: readonly FieldIssue[] = outcome.status === 'invalid' ? outcome.issues : [];

  const touch = (field: string) => () => {
    setTouched((current) => new Set(current).add(`${kind}.${field}`));
  };
  // A field is only marked once the user has left it: no red form on arrival or mid-typing.
  const error = (field: string): string | undefined => {
    const issue = issues.find((candidate) => candidate.field === field);
    return issue !== undefined && touched.has(`${kind}.${field}`)
      ? issueMessage(issue.code, locale)
      : undefined;
  };
  function setter<K extends ContentKind>(form: K) {
    return (change: Partial<ContentForms[K]>) => {
      session.setForm(form, change);
    };
  }
  const shared = { error, touch, t: t.form };

  return (
    <section className="qr-side-section" aria-labelledby={headingId}>
      <h2 id={headingId} className="qr-side-label">
        {t.content.title}
      </h2>
      <div className="qr-field">
        <label htmlFor={typeId}>{t.content.type}</label>
        <span className="qr-select qr-select-icon">
          <Icon name={TEMPLATE_ICONS[kind]} size={18} />
          <select
            id={typeId}
            value={kind}
            onChange={(event) => {
              const chosen = CONTENT_KINDS.find((option) => option === event.target.value);
              if (chosen !== undefined) {
                session.setKind(chosen);
              }
            }}
          >
            {CONTENT_KINDS.map((option) => (
              <option key={option} value={option}>
                {t.templates[option]}
              </option>
            ))}
          </select>
          <Icon name="chevron-down" size={16} />
        </span>
      </div>
      {kind === 'text' && <TextForm form={forms.text} set={setter('text')} {...shared} />}
      {kind === 'wifi' && <WifiForm form={forms.wifi} set={setter('wifi')} {...shared} />}
      {kind === 'contact' && (
        <ContactForm form={forms.contact} set={setter('contact')} {...shared} />
      )}
      {kind === 'email' && <EmailForm form={forms.email} set={setter('email')} {...shared} />}
      {kind === 'sms' && <SmsForm form={forms.sms} set={setter('sms')} {...shared} />}
      {kind === 'phone' && <PhoneForm form={forms.phone} set={setter('phone')} {...shared} />}
      {kind === 'event' && <EventForm form={forms.event} set={setter('event')} {...shared} />}
    </section>
  );
}

function TextForm({ form, set, t }: FormProps<'text'>): React.JSX.Element {
  return (
    <TextField
      label={t.text}
      value={form.text}
      multiline
      rows={2}
      onChange={(text) => {
        set({ text });
      }}
    />
  );
}

function WifiForm({ form, set, error, touch, t }: FormProps<'wifi'>): React.JSX.Element {
  const securityName = useId();
  const passwordId = useId();
  const [visible, setVisible] = useState(false);
  const passwordError = error('password');
  const options: { value: WifiSecurity; label: string }[] = [
    { value: 'WPA', label: 'WPA' },
    { value: 'WEP', label: 'WEP' },
    { value: 'none', label: t.securityNone },
  ];
  return (
    <>
      <TextField
        label={t.ssid}
        value={form.ssid}
        error={error('ssid')}
        onBlur={touch('ssid')}
        onChange={(ssid) => {
          set({ ssid });
        }}
      />
      {form.security !== 'none' && (
        <div className="qr-field">
          <label htmlFor={passwordId}>{t.password}</label>
          <div className="qr-input-with-button">
            <input
              id={passwordId}
              className="qr-input"
              type={visible ? 'text' : 'password'}
              value={form.password}
              maxLength={MAX_INPUT_CHARS}
              autoComplete="off"
              aria-invalid={passwordError !== undefined}
              aria-describedby={passwordError === undefined ? undefined : `${passwordId}-error`}
              onBlur={touch('password')}
              onChange={(event) => {
                set({ password: event.target.value });
              }}
            />
            <button
              type="button"
              className="qr-input-button"
              aria-pressed={visible}
              aria-label={t.showPassword}
              onClick={() => {
                setVisible(!visible);
              }}
            >
              <Icon name="eye" size={16} />
              {visible ? t.hide : t.show}
            </button>
          </div>
          {passwordError !== undefined && (
            <p id={`${passwordId}-error`} className="field-error">
              {passwordError}
            </p>
          )}
        </div>
      )}
      <Segmented
        legend={t.security}
        name={securityName}
        value={form.security}
        options={options}
        hint={t.securityHint}
        onChange={(security) => {
          set({ security });
        }}
      />
      <Check
        label={t.hidden}
        checked={form.hidden}
        onChange={(hidden) => {
          set({ hidden });
        }}
      />
    </>
  );
}

function ContactForm({ form, set, error, touch, t }: FormProps<'contact'>): React.JSX.Element {
  const formatName = useId();
  const nameError = error('name');
  const text = (
    field: 'firstName' | 'lastName' | 'organization' | 'title' | 'address' | 'note',
    label: string,
    options: { error?: string | undefined; wide?: boolean; multiline?: boolean } = {},
  ): React.JSX.Element => (
    <TextField
      label={label}
      value={form[field]}
      onBlur={touch(field === 'organization' || field.endsWith('Name') ? 'name' : field)}
      onChange={(value) => {
        set({ [field]: value });
      }}
      {...options}
    />
  );
  return (
    <>
      {text('firstName', t.firstName, { error: nameError })}
      {text('lastName', t.lastName, { error: nameError })}
      {text('organization', t.organization)}
      {text('title', t.jobTitle)}
      <TextField
        label={t.mobilePhone}
        type="tel"
        value={form.mobilePhone}
        error={error('mobilePhone')}
        onBlur={touch('mobilePhone')}
        onChange={(mobilePhone) => {
          set({ mobilePhone });
        }}
      />
      <TextField
        label={t.workPhone}
        type="tel"
        value={form.workPhone}
        error={error('workPhone')}
        onBlur={touch('workPhone')}
        onChange={(workPhone) => {
          set({ workPhone });
        }}
      />
      <TextField
        label={t.email}
        type="email"
        value={form.email}
        error={error('email')}
        onBlur={touch('email')}
        onChange={(email) => {
          set({ email });
        }}
      />
      <TextField
        label={t.website}
        type="url"
        value={form.website}
        onChange={(website) => {
          set({ website });
        }}
      />
      {text('address', t.address, { wide: true })}
      {text('note', t.note, { wide: true, multiline: true })}
      <Segmented
        legend={t.format}
        name={formatName}
        value={form.format}
        options={[
          { value: 'vcard3', label: t.vcard },
          { value: 'mecard', label: t.mecard },
        ]}
        hint={t.mecardHint}
        onChange={(format) => {
          set({ format });
        }}
      />
    </>
  );
}

function EmailForm({ form, set, error, touch, t }: FormProps<'email'>): React.JSX.Element {
  return (
    <>
      <TextField
        label={t.emailAddress}
        type="email"
        value={form.address}
        error={error('address')}
        onBlur={touch('address')}
        onChange={(address) => {
          set({ address });
        }}
      />
      <TextField
        label={t.subject}
        value={form.subject}
        onChange={(subject) => {
          set({ subject });
        }}
      />
      <TextField
        label={t.body}
        value={form.body}
        multiline
        wide
        onChange={(body) => {
          set({ body });
        }}
      />
    </>
  );
}

function SmsForm({ form, set, error, touch, t }: FormProps<'sms'>): React.JSX.Element {
  return (
    <>
      <TextField
        label={t.number}
        type="tel"
        value={form.number}
        error={error('number')}
        onBlur={touch('number')}
        onChange={(number) => {
          set({ number });
        }}
      />
      <TextField
        label={t.message}
        value={form.message}
        multiline
        wide
        onChange={(message) => {
          set({ message });
        }}
      />
    </>
  );
}

function PhoneForm({ form, set, error, touch, t }: FormProps<'phone'>): React.JSX.Element {
  return (
    <TextField
      label={t.number}
      type="tel"
      value={form.number}
      error={error('number')}
      onBlur={touch('number')}
      onChange={(number) => {
        set({ number });
      }}
    />
  );
}

/** A date input's value when "all day" changes: the day alone, or the day at 9:00. */
function switchDay(value: string, allDay: boolean): string {
  if (value === '') {
    return '';
  }
  return allDay ? value.slice(0, 10) : `${value.slice(0, 10)}T09:00`;
}

function EventForm({ form, set, error, touch, t }: FormProps<'event'>): React.JSX.Element {
  const type = form.allDay ? 'date' : 'datetime-local';
  return (
    <>
      <TextField
        label={t.title}
        value={form.title}
        error={error('title')}
        onBlur={touch('title')}
        wide
        onChange={(title) => {
          set({ title });
        }}
      />
      <TextField
        label={t.start}
        type={type}
        value={form.start}
        error={error('start')}
        onBlur={touch('start')}
        onChange={(start) => {
          set({ start });
        }}
      />
      <TextField
        label={t.end}
        type={type}
        value={form.end}
        error={error('end')}
        onBlur={touch('end')}
        onChange={(end) => {
          set({ end });
        }}
      />
      <Check
        label={t.allDay}
        checked={form.allDay}
        onChange={(allDay) => {
          set({
            allDay,
            start: switchDay(form.start, allDay),
            end: switchDay(form.end, allDay),
          });
        }}
      />
      <TextField
        label={t.location}
        value={form.location}
        onChange={(location) => {
          set({ location });
        }}
      />
      <TextField
        label={t.description}
        value={form.description}
        multiline
        wide
        onChange={(description) => {
          set({ description });
        }}
      />
    </>
  );
}
