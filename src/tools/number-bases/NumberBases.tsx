import { useEffect, useId, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { useMessages } from '../../app/i18n/translations';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { Link } from '../../app/router/Link';
import { MAX_BASE, MIN_BASE } from '../../engines/number-bases/Radix';
import type { FormatOptions } from '../../engines/number-bases/RadixFormatter';
import { Icon } from '../../ui/icons';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useStore } from '../../ui/store';
import { presetOf } from './aliases';
import { BitView } from './BitView';
import { NUMBER_BASES_ID } from './definition';
import {
  FIELD_IDS,
  type FieldId,
  type NumberBasesSession,
  type NumberBasesState,
} from './NumberBasesSession';
import { problemText, texts } from './texts';
import { TwosComplement } from './TwosComplement';

/** What the tool needs of `navigator.clipboard`. */
export interface ClipboardWriter {
  writeText(text: string): Promise<void>;
}

export interface NumberBasesProps {
  readonly alias: ToolAlias;
  readonly session: NumberBasesSession;
  readonly clipboard: ClipboardWriter | undefined;
}

/** How long "Copied" stays on a button. */
const COPIED_MS = 2000;

/** A repeated message gets a no-break space, or loses it, so screen readers read it again. */
function nextStatus(previous: string, message: string): string {
  return previous === message ? `${message}\u00a0` : message;
}

const BASES = Array.from({ length: MAX_BASE - MIN_BASE + 1 }, (_, index) => MIN_BASE + index);

const GROUPINGS: readonly FormatOptions['grouping'][] = ['none', 'standard', 'bytes'];
const SEPARATORS: readonly FormatOptions['separator'][] = ['space', 'underscore'];

/**
 * The number base tool: one whole number in binary, octal, decimal, hexadecimal and a base
 * of your choice at once, its bits to flip, and its two's complement. Numbers, not text:
 * the encoder turns a text into bytes. Everything is computed in the browser.
 */
export function NumberBases({ alias, session, clipboard }: NumberBasesProps): React.JSX.Element {
  const locale = useLocale();
  const t = useMessages(texts);
  const state = useStore(session);
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState<FieldId | null>(null);
  const copiedTimer = useRef<number | undefined>(undefined);
  const inputs = useRef(new Map<FieldId, HTMLInputElement>());
  const ids = useId();
  const { lead, error, texts: fieldTexts, customBase, format } = state;

  // Another address of the tool (search, link, Back) opens on its own field, on the same page.
  const preset = presetOf(alias.preset);
  useEffect(() => {
    session.applyPreset(preset);
  }, [session, preset]);

  useEffect(
    () => () => {
      window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  function announce(message: string): void {
    setStatus((previous) => nextStatus(previous, message));
  }

  function nameOf(field: FieldId): string {
    return field === 'custom' ? t.customName(customBase) : t.fields[field];
  }

  function copy(field: FieldId): void {
    const done = (): void => {
      setCopied(field);
      announce(t.copiedStatus(nameOf(field)));
      window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => {
        setCopied(null);
      }, COPIED_MS);
    };
    const fail = (): void => {
      announce(t.copyFailed);
      inputs.current.get(field)?.select();
    };
    if (clipboard === undefined) {
      fail();
      return;
    }
    clipboard.writeText(fieldTexts[field]).then(done, fail);
  }

  function toggleBit(bit: number): void {
    session.toggleBit(bit);
    const { value, bitView } = session.getState();
    if (bitView.status === 'ready') {
      const on = bitView.bits[bitView.width - 1 - bit] === 1;
      announce(t.bitFlipped(bit, on, (value ?? 0n).toString()));
    }
  }

  const order = [lead, ...FIELD_IDS.filter((field) => field !== lead)];
  const empty = state.value === undefined && error === undefined;
  const formatNumber = (n: number): string => new Intl.NumberFormat(locale).format(n);

  return (
    <>
      <div className="nb">
        <ToolBand
          toolId={NUMBER_BASES_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="code"
          tint="green"
        />
        <p className="visually-hidden" role="status">
          {status}
        </p>
        <div className="nb-work">
          <div className="nb-col">
            <section className="nb-card" aria-labelledby={`${ids}-title`}>
              <div className="nb-card-head">
                <h2 id={`${ids}-title`}>{t.fieldsTitle}</h2>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={empty}
                  onClick={() => {
                    session.clear();
                    announce(t.cleared);
                  }}
                >
                  <Icon name="eraser" size={17} />
                  {t.clear}
                </button>
              </div>
              <div className="nb-fields">
                {order.map((field) => (
                  <Field
                    key={field}
                    field={field}
                    state={state}
                    name={nameOf(field)}
                    id={`${ids}-${field}`}
                    copied={copied === field}
                    problem={
                      error?.field === field ? problemText(t, error.error, formatNumber) : undefined
                    }
                    inputRef={(element) => {
                      if (element === null) inputs.current.delete(field);
                      else inputs.current.set(field, element);
                    }}
                    onType={(text) => {
                      session.type(field, text);
                    }}
                    onSettle={() => {
                      session.settle();
                    }}
                    onCopy={() => {
                      copy(field);
                    }}
                    onBase={(base) => {
                      session.setCustomBase(base);
                    }}
                  />
                ))}
              </div>
              {state.facts !== undefined && (
                <p className="nb-facts">{t.size(state.facts.bits, state.facts.bytes)}</p>
              )}
              <fieldset className="nb-display">
                <legend>{t.display}</legend>
                <label className="nb-select">
                  <span>{t.grouping}</span>
                  <select
                    value={format.grouping}
                    onChange={(event) => {
                      session.setFormat({
                        grouping: event.target.value as FormatOptions['grouping'],
                      });
                    }}
                  >
                    {GROUPINGS.map((option) => (
                      <option key={option} value={option}>
                        {t.groupings[option]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="nb-select">
                  <span>{t.separator}</span>
                  <select
                    value={format.separator}
                    onChange={(event) => {
                      session.setFormat({
                        separator: event.target.value as FormatOptions['separator'],
                      });
                    }}
                  >
                    {SEPARATORS.map((option) => (
                      <option key={option} value={option}>
                        {t.separators[option]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="nb-check">
                  <input
                    type="checkbox"
                    checked={format.prefix}
                    onChange={(event) => {
                      session.setFormat({ prefix: event.target.checked });
                    }}
                  />
                  {t.prefix}
                </label>
                <label className="nb-check">
                  <input
                    type="checkbox"
                    checked={format.uppercase}
                    onChange={(event) => {
                      session.setFormat({ uppercase: event.target.checked });
                    }}
                  />
                  {t.uppercase}
                </label>
              </fieldset>
            </section>

            <p className="nb-note">
              {t.encoderNote} <Link to="/developer/encode">{t.encoderLink}</Link>
            </p>

            <BitView
              state={state}
              onToggle={toggleBit}
              onWidth={(width) => {
                session.setWidth(width);
              }}
              onSigned={(signed) => {
                session.setSigned(signed);
              }}
            />

            {state.rows !== undefined && <TwosComplement rows={state.rows} format={format} />}
          </div>
        </div>
      </div>
      <div className="nb-help">
        <ToolHelp steps={t.help.steps} tips={t.help.tips} />
      </div>
    </>
  );
}

interface FieldProps {
  readonly field: FieldId;
  readonly state: NumberBasesState;
  readonly name: string;
  readonly id: string;
  readonly copied: boolean;
  readonly problem: string | undefined;
  readonly inputRef: (element: HTMLInputElement | null) => void;
  readonly onType: (text: string) => void;
  readonly onSettle: () => void;
  readonly onCopy: () => void;
  readonly onBase: (base: number) => void;
}

/** One number: its label, the text, a copy button, and the digits it takes or its mistake. */
function Field({
  field,
  state,
  name,
  id,
  copied,
  problem,
  inputRef,
  onType,
  onSettle,
  onCopy,
  onBase,
}: FieldProps): React.JSX.Element {
  const t = useMessages(texts);
  const text = state.texts[field];
  const base = field === 'custom' ? state.customBase : { dec: 10, hex: 16, bin: 2, oct: 8 }[field];
  return (
    <div className={`nb-field${problem === undefined ? '' : ' has-error'}`}>
      <div className="nb-field-head">
        <label htmlFor={id}>{name}</label>
        {field === 'custom' && (
          <select
            className="nb-base"
            aria-label={t.customBase}
            value={state.customBase}
            onChange={(event) => {
              onBase(Number(event.target.value));
            }}
          >
            {BASES.map((option) => (
              <option key={option} value={option}>
                {t.baseOption(option)}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="nb-field-row">
        <input
          id={id}
          ref={inputRef}
          type="text"
          className="nb-input"
          value={text}
          placeholder={t.placeholder}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={problem !== undefined}
          aria-describedby={`${id}-note`}
          onChange={(event) => {
            onType(event.target.value);
          }}
          onBlur={onSettle}
        />
        <button
          type="button"
          className="icon-button"
          aria-label={t.copy(name)}
          disabled={text === '' || problem !== undefined}
          onClick={onCopy}
        >
          <Icon name={copied ? 'check' : 'copy'} size={18} />
        </button>
      </div>
      <p
        id={`${id}-note`}
        className={problem === undefined ? 'nb-hint' : 'nb-error'}
        role={problem === undefined ? undefined : 'alert'}
      >
        {problem ?? t.digits(base)}
      </p>
    </div>
  );
}
