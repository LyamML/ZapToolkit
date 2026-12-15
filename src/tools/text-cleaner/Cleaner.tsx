import { useEffect, useId, useMemo, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { UnifiedRow } from '../../engines/diff/DiffLayout';
import type { InlinePart } from '../../engines/diff/InlineDiff';
import {
  type BlankLines,
  type CleanOptions,
  type JoinMode,
  type LineOrder,
  type QuoteStyle,
} from '../../engines/text-clean/CleanOptions';
import { DropZone } from '../../ui/DropZone';
import { Icon } from '../../ui/icons';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useStore } from '../../ui/store';
import type { CleanerSession } from './CleanerSession';
import { TEXT_CLEANER_ID } from './definition';
import { texts } from './texts';

/** What the tool needs of `navigator.clipboard`. */
export interface ClipboardAccess {
  writeText(text: string): Promise<void>;
}

export interface CleanerProps {
  readonly session: CleanerSession;
  readonly clipboard: ClipboardAccess | undefined;
  /** Hands the result to the visitor as a file. */
  readonly onSave: (text: string, name: string) => void;
}

type Texts = (typeof texts)['en'];

/** How long "Copied" stays on the button. */
const COPIED_MS = 2000;

/** A reminder for screen readers: a repeated message gets a no-break space, so it is read again. */
function nextStatus(previous: string, message: string): string {
  return previous === message ? `${message}\xa0` : message;
}

interface CheckProps {
  readonly label: string;
  readonly hint?: string;
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly onChange: (checked: boolean) => void;
}

function Check({
  label,
  hint,
  checked,
  disabled = false,
  onChange,
}: CheckProps): React.JSX.Element {
  const hintId = useId();
  return (
    <div className="clean-check">
      <label>
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          aria-describedby={hint === undefined ? undefined : hintId}
          onChange={(event) => {
            onChange(event.target.checked);
          }}
        />
        {label}
      </label>
      {hint !== undefined && (
        <p className="clean-hint" id={hintId}>
          {hint}
        </p>
      )}
    </div>
  );
}

interface ChoiceProps<Value extends string> {
  readonly legend: string;
  readonly choices: Readonly<Record<Value, string>>;
  readonly value: Value;
  readonly onChange: (value: Value) => void;
}

function Choice<Value extends string>({
  legend,
  choices,
  value,
  onChange,
}: ChoiceProps<Value>): React.JSX.Element {
  const name = useId();
  return (
    <fieldset className="clean-choice">
      <legend>{legend}</legend>
      {(Object.keys(choices) as Value[]).map((choice) => (
        <label key={choice}>
          <input
            type="radio"
            name={name}
            checked={value === choice}
            onChange={() => {
              onChange(choice);
            }}
          />
          {choices[choice]}
        </label>
      ))}
    </fieldset>
  );
}

/**
 * The text cleaner: a text, the rules to apply to it, the result with what each rule changed,
 * and the lines changed before and after. The text stays on the page.
 */
export function Cleaner({ session, clipboard, onSave }: CleanerProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const copiedTimer = useRef<number | undefined>(undefined);
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState(false);
  const { options, text, report } = state;
  const numbers = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const number = (value: number): string => numbers.format(value);
  const empty = text === '';
  const set = (patch: Partial<CleanOptions>): void => {
    session.setOptions(patch);
  };

  useEffect(
    () => () => {
      window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  function copy(): void {
    if (clipboard === undefined) return;
    clipboard.writeText(report.text).then(
      () => {
        setCopied(true);
        setStatus((previous) => nextStatus(previous, t.result.copiedStatus));
        window.clearTimeout(copiedTimer.current);
        copiedTimer.current = window.setTimeout(() => {
          setCopied(false);
        }, COPIED_MS);
      },
      () => {
        setStatus((previous) => nextStatus(previous, t.result.copyFailed));
      },
    );
  }

  return (
    <div className="clean">
      <ToolBand
        toolId={TEXT_CLEANER_ID}
        toolName={t.toolName}
        description={t.subtitle}
        icon="sparkle"
        tint="coral"
      />
      <p className="visually-hidden" role="status">
        {status}
      </p>
      <div className="clean-work">
        <div className="clean-col">
          <section className="clean-card clean-input" aria-labelledby={`${id}-text-label`}>
            <div className="clean-card-head">
              <h2 id={`${id}-text-label`}>
                <label htmlFor={`${id}-text`}>{t.text}</label>
              </h2>
              <button
                type="button"
                className="button button-small"
                onClick={() => {
                  session.setText(t.exampleText);
                  area.current?.focus();
                }}
              >
                <Icon name="sparkle" size={16} />
                {t.example}
              </button>
              <button
                type="button"
                className="button button-small"
                disabled={empty}
                onClick={() => {
                  session.clear();
                  area.current?.focus();
                }}
              >
                <Icon name="eraser" size={16} />
                {t.clear}
              </button>
            </div>
            <textarea
              id={`${id}-text`}
              ref={area}
              className="clean-field"
              rows={7}
              value={text}
              placeholder={t.textPlaceholder}
              spellCheck={false}
              autoComplete="off"
              onChange={(event) => {
                session.setText(event.target.value);
              }}
            />
            <DropZone
              accept="text/*,.txt,.md,.csv,.json,.html,.srt,.log"
              multiple={false}
              buttonLabel={t.chooseFile}
              onFiles={(files) => {
                const file = files[0];
                if (file !== undefined) void session.loadFile(file);
              }}
            >
              {state.fileName === undefined ? t.dropText : t.fileLoaded(state.fileName)}
            </DropZone>
          </section>

          {state.failure !== undefined ? (
            <p className="clean-error" role="alert">
              <Icon name="alert" size={18} />
              {t.failed[state.failure]}
            </p>
          ) : state.busy ? (
            <p className="clean-busy" role="status">
              <progress aria-label={t.busy} />
              {t.busy}
            </p>
          ) : null}

          <section className="clean-card" aria-labelledby={`${id}-rules`}>
            <h2 id={`${id}-rules`}>{t.rules.title}</h2>
            <p className="clean-hint">{t.rules.hint}</p>
            <div className="clean-rules">
              <RuleGroup title={t.rules.spaces}>
                <Check
                  label={t.rules.trimEnds}
                  checked={options.trimEnds}
                  onChange={(trimEnds) => {
                    set({ trimEnds });
                  }}
                />
                <Check
                  label={t.rules.trimStarts}
                  checked={options.trimStarts}
                  onChange={(trimStarts) => {
                    set({ trimStarts });
                  }}
                />
                <Check
                  label={t.rules.collapseSpaces}
                  checked={options.collapseSpaces}
                  onChange={(collapseSpaces) => {
                    set({ collapseSpaces });
                  }}
                />
                <Choice<BlankLines>
                  legend={t.rules.blankLines}
                  choices={t.rules.blankChoices}
                  value={options.blankLines}
                  onChange={(blankLines) => {
                    set({ blankLines });
                  }}
                />
              </RuleGroup>

              <RuleGroup title={t.rules.lineBreaks}>
                <Choice<JoinMode>
                  legend={t.rules.lineBreaks}
                  choices={t.rules.joinChoices}
                  value={options.join}
                  onChange={(join) => {
                    set({ join });
                  }}
                />
                <Check
                  label={t.rules.rejoinHyphenated}
                  hint={t.rules.rejoinHyphenatedHint}
                  checked={options.rejoinHyphenated}
                  onChange={(rejoinHyphenated) => {
                    set({ rejoinHyphenated });
                  }}
                />
              </RuleGroup>

              <RuleGroup title={t.rules.characters}>
                <Check
                  label={t.rules.removeInvisible}
                  checked={options.removeInvisible}
                  onChange={(removeInvisible) => {
                    set({ removeInvisible });
                  }}
                />
                <Check
                  label={t.rules.plainSpaces}
                  checked={options.plainSpaces}
                  onChange={(plainSpaces) => {
                    set({ plainSpaces });
                  }}
                />
                <Check
                  label={t.rules.keepFrenchSpaces}
                  hint={t.rules.keepFrenchSpacesHint}
                  checked={options.keepFrenchSpaces}
                  disabled={!options.plainSpaces}
                  onChange={(keepFrenchSpaces) => {
                    set({ keepFrenchSpaces });
                  }}
                />
                <Check
                  label={t.rules.removeEmoji}
                  checked={options.removeEmoji}
                  onChange={(removeEmoji) => {
                    set({ removeEmoji });
                  }}
                />
                <Choice<QuoteStyle>
                  legend={t.rules.quotes}
                  choices={t.rules.quoteChoices}
                  value={options.quotes}
                  onChange={(quotes) => {
                    set({ quotes });
                  }}
                />
              </RuleGroup>

              <RuleGroup title={t.rules.content}>
                <Check
                  label={t.rules.stripHtml}
                  hint={t.rules.stripHtmlHint}
                  checked={options.stripHtml}
                  onChange={(stripHtml) => {
                    set({ stripHtml });
                  }}
                />
                <Check
                  label={t.rules.removeLineNumbers}
                  hint={t.rules.removeLineNumbersHint}
                  checked={options.removeLineNumbers}
                  onChange={(removeLineNumbers) => {
                    set({ removeLineNumbers });
                  }}
                />
                <Check
                  label={t.rules.removeBullets}
                  checked={options.removeBullets}
                  onChange={(removeBullets) => {
                    set({ removeBullets });
                  }}
                />
              </RuleGroup>

              <RuleGroup title={t.rules.lines}>
                <Check
                  label={t.rules.removeDuplicates}
                  checked={options.removeDuplicateLines}
                  onChange={(removeDuplicateLines) => {
                    set({ removeDuplicateLines });
                  }}
                />
                <Check
                  label={t.rules.ignoreCase}
                  checked={options.ignoreCaseInDuplicates}
                  disabled={!options.removeDuplicateLines}
                  onChange={(ignoreCaseInDuplicates) => {
                    set({ ignoreCaseInDuplicates });
                  }}
                />
                <Choice<LineOrder>
                  legend={t.rules.orderLegend}
                  choices={t.rules.orderChoices}
                  value={options.order}
                  onChange={(order) => {
                    set({ order });
                  }}
                />
                {options.order === 'shuffle' && (
                  <button
                    type="button"
                    className="button button-small clean-shuffle"
                    onClick={() => {
                      session.shuffleAgain();
                    }}
                  >
                    <Icon name="refresh" size={16} />
                    {t.rules.shuffleAgain}
                  </button>
                )}
                <Check
                  label={t.rules.addLineNumbers}
                  checked={options.addLineNumbers}
                  onChange={(addLineNumbers) => {
                    set({ addLineNumbers });
                  }}
                />
              </RuleGroup>
            </div>
          </section>

          <section className="clean-card" aria-labelledby={`${id}-result`}>
            <div className="clean-card-head">
              <h2 id={`${id}-result`}>
                <label htmlFor={`${id}-result-text`}>{t.result.title}</label>
              </h2>
              <button
                type="button"
                className="button button-small"
                disabled={empty || clipboard === undefined}
                onClick={copy}
              >
                <Icon name={copied ? 'check' : 'copy'} size={16} />
                {copied ? t.result.copied : t.result.copy}
              </button>
              <button
                type="button"
                className="button button-small"
                disabled={empty}
                onClick={() => {
                  onSave(
                    report.text,
                    state.fileName === undefined
                      ? t.result.downloadName
                      : t.result.downloadOf(state.fileName),
                  );
                }}
              >
                <Icon name="download" size={16} />
                {t.result.download}
              </button>
            </div>
            <textarea
              id={`${id}-result-text`}
              className="clean-field"
              rows={7}
              readOnly
              aria-label={t.result.label}
              aria-busy={state.busy}
              value={report.text}
              spellCheck={false}
            />
          </section>

          <section className="clean-card" aria-labelledby={`${id}-steps`}>
            <h2 id={`${id}-steps`}>{t.steps.title}</h2>
            {report.steps.length === 0 ? (
              <p className="clean-hint">{t.steps.none}</p>
            ) : (
              <ol className="clean-steps" aria-busy={state.busy}>
                {report.steps.map(({ step, count }) => (
                  <li key={step} className={count === 0 ? 'is-idle' : undefined}>
                    {count === 0 ? `${t.steps.done[step]('0')} (${t.steps.nothing})` : null}
                    {count > 0 ? t.steps.done[step](number(count)) : null}
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="clean-card" aria-labelledby={`${id}-preview`}>
            <h2 id={`${id}-preview`}>{t.preview.title}</h2>
            {empty ? (
              <p className="clean-hint">{t.preview.waiting}</p>
            ) : report.preview.identical ? (
              <p className="clean-hint" data-testid="identical">
                {t.preview.identical}
              </p>
            ) : (
              <>
                <div className="clean-table-wrap">
                  <table className="clean-table" aria-busy={state.busy}>
                    <thead>
                      <tr>
                        <th scope="col">{t.preview.line}</th>
                        <th scope="col" colSpan={2}>
                          {t.preview.title}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.preview.rows.map((row, index) => (
                        <PreviewRow key={index} row={row} t={t} number={number} />
                      ))}
                    </tbody>
                  </table>
                </div>
                {report.preview.totalRows > report.preview.rows.length && (
                  <p className="clean-hint">
                    {t.preview.rowsShown(
                      number(report.preview.rows.length),
                      number(report.preview.totalRows),
                    )}
                  </p>
                )}
              </>
            )}
          </section>

          <ToolHelp steps={t.help.steps} tips={t.help.tips} />
        </div>
      </div>
    </div>
  );
}

function RuleGroup({
  title,
  children,
}: {
  readonly title: string;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="clean-group" role="group" aria-label={title}>
      <h3>{title}</h3>
      {children}
    </div>
  );
}

interface PreviewRowProps {
  readonly row: UnifiedRow;
  readonly t: Texts;
  readonly number: (value: number) => string;
}

/** A line before (marked removed, its lost parts underlined) or after, or a fold of lines. */
function PreviewRow({ row, t, number }: PreviewRowProps): React.JSX.Element {
  if (row.kind === 'fold') {
    return (
      <tr className="clean-fold">
        <td colSpan={3}>{t.preview.fold(number(row.count))}</td>
      </tr>
    );
  }
  const line = row.kind === 'added' ? row.new : row.old;
  const tone = row.kind === 'removed' ? 'is-removed' : row.kind === 'added' ? 'is-added' : '';
  const sign = row.kind === 'removed' ? '−' : row.kind === 'added' ? '+' : '';
  return (
    <tr className={tone}>
      <td className="clean-num">{line.number}</td>
      <td className="clean-sign">
        {sign !== '' && (
          <>
            <span aria-hidden="true">{sign}</span>
            <span className="visually-hidden">
              {row.kind === 'removed' ? t.preview.removed : t.preview.added}
            </span>
          </>
        )}
      </td>
      <td className="clean-code">
        {line.parts === undefined
          ? line.text
          : line.parts.map((part: InlinePart, index) =>
              part.changed ? (
                row.kind === 'added' ? (
                  <ins key={index}>{part.text}</ins>
                ) : (
                  <del key={index}>{part.text}</del>
                )
              ) : (
                part.text
              ),
            )}
      </td>
    </tr>
  );
}
