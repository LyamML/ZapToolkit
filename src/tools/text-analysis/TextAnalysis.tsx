import { useEffect, useId, useMemo, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { secondsAt } from '../../engines/text-stats/Pace';
import { Icon } from '../../ui/icons';
import { DropZone } from '../../ui/DropZone';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useStore } from '../../ui/store';
import { TEXT_ANALYSIS_ID } from './definition';
import { formatDuration } from './format';
import {
  CUSTOM_LIMIT_MAX,
  PACE_RANGE,
  type Focus,
  type LimitChoice,
  type TextAnalysisSession,
  type TextAnalysisState,
} from './TextAnalysisSession';
import { texts } from './texts';

/** What the tool needs of `navigator.clipboard`. */
export interface ClipboardAccess {
  writeText(text: string): Promise<void>;
}

export interface TextAnalysisProps {
  readonly session: TextAnalysisSession;
  readonly clipboard: ClipboardAccess | undefined;
}

type Texts = (typeof texts)['en'];
type Section = 'counts' | 'time' | 'limits' | 'words' | 'phrases' | 'duplicates';

const SECTIONS: readonly Section[] = ['counts', 'time', 'limits', 'words', 'phrases', 'duplicates'];
/** The section each focus puts first. */
const FIRST: Record<Focus, Section> = {
  overview: 'counts',
  counts: 'counts',
  limits: 'limits',
  time: 'time',
  duplicates: 'duplicates',
  phrases: 'phrases',
};

/** How long "Copied" stays on the button, and how many words the list shows. */
const COPIED_MS = 2000;
const LISTED_WORDS = 25;
const LISTED_PHRASES = 20;
const LISTED_DUPLICATES = 30;
const LIMIT_CHOICES: readonly LimitChoice[] = ['post', 'sms', 'custom'];

function orderOf(focus: Focus): Section[] {
  const first = FIRST[focus];
  return [first, ...SECTIONS.filter((section) => section !== first)];
}

interface NumberFieldProps {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly onCommit: (value: number) => void;
}

/** A number the visitor types: committed when it is in range, put back when the field is left. */
function NumberField({
  id,
  label,
  value,
  min,
  max,
  onCommit,
}: NumberFieldProps): React.JSX.Element {
  // Undefined: the field shows the value the session holds.
  const [draft, setDraft] = useState<string | undefined>(undefined);
  return (
    <label className="textan-number" htmlFor={id}>
      <span>{label}</span>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={draft ?? String(value)}
        onChange={(event) => {
          setDraft(event.target.value);
          const next = Number(event.target.value);
          if (event.target.value !== '' && Number.isInteger(next) && next >= min && next <= max) {
            onCommit(next);
          }
        }}
        onBlur={() => {
          setDraft(undefined);
        }}
      />
    </label>
  );
}

/** A reminder for screen readers: a repeated message gets a no-break space, so it is read again. */
function nextStatus(previous: string, message: string): string {
  return previous === message ? `${message}\u00a0` : message;
}

function summaryOf(state: TextAnalysisState, t: Texts, numbers: Intl.NumberFormat): string {
  const { counts } = state.analysis;
  const line = (label: string, value: string): string => `${label}: ${value}`;
  return [
    line(t.summary.words, numbers.format(counts.words)),
    line(t.summary.characters, numbers.format(counts.characters)),
    line(t.summary.charactersWithoutSpaces, numbers.format(counts.charactersWithoutSpaces)),
    line(t.summary.sentences, numbers.format(counts.sentences)),
    line(t.summary.paragraphs, numbers.format(counts.paragraphs)),
    line(t.summary.lines, numbers.format(counts.lines)),
    line(t.summary.reading, formatDuration(secondsAt(counts.words, state.readingWpm))),
    line(t.summary.speaking, formatDuration(secondsAt(counts.words, state.speakingWpm))),
  ].join('\n');
}

/**
 * The text analysis tool: a text, and its counts, reading time, limit bar, frequent words,
 * repeated phrases and doubled words. The section of the alias the visitor came by comes first.
 * The text stays on the page.
 */
export function TextAnalysis({ session, clipboard }: TextAnalysisProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const copiedTimer = useRef<number | undefined>(undefined);
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState(false);
  const { analysis, text, limit } = state;
  const { counts, averages } = analysis;
  const numbers = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const decimals = useMemo(
    () => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }),
    [locale],
  );
  const number = (value: number): string => numbers.format(value);
  const empty = text === '';

  useEffect(
    () => () => {
      window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  function copy(): void {
    if (clipboard === undefined) return;
    clipboard.writeText(summaryOf(state, t, numbers)).then(
      () => {
        setCopied(true);
        setStatus((previous) => nextStatus(previous, t.copiedStatus));
        window.clearTimeout(copiedTimer.current);
        copiedTimer.current = window.setTimeout(() => {
          setCopied(false);
        }, COPIED_MS);
      },
      () => {
        setStatus((previous) => nextStatus(previous, t.copyFailed));
      },
    );
  }

  const figures: readonly (readonly [string, string])[] = [
    [t.counts.words, number(counts.words)],
    [t.counts.characters, number(counts.characters)],
    [t.counts.charactersWithoutSpaces, number(counts.charactersWithoutSpaces)],
    [t.counts.sentences, number(counts.sentences)],
    [t.counts.paragraphs, number(counts.paragraphs)],
    [t.counts.lines, number(counts.lines)],
  ];
  const words = state.ignoreStopWords ? analysis.frequentWithoutStopWords : analysis.frequent;
  const phrases = state.ignoreStopWords ? analysis.phrasesWithoutStopWords : analysis.phrases;
  const percent = Math.min(100, (limit.used / limit.limit) * 100);

  const sections: Record<Section, React.JSX.Element> = {
    counts: (
      <section className="textan-card" aria-labelledby={`${id}-counts`}>
        <h2 id={`${id}-counts`}>{t.counts.title}</h2>
        <dl className="textan-figures" aria-busy={state.busy}>
          {figures.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="textan-hint">
          {t.counts.wordLength}: {t.counts.letters(decimals.format(averages.wordLength))}
          {' · '}
          {t.counts.sentenceLength}: {t.counts.wordsUnit(decimals.format(averages.sentenceLength))}
        </p>
      </section>
    ),
    time: (
      <section className="textan-card" aria-labelledby={`${id}-time`}>
        <h2 id={`${id}-time`}>{t.time.title}</h2>
        <div className="textan-times">
          {(
            [
              ['reading', t.time.reading, state.readingWpm],
              ['speaking', t.time.speaking, state.speakingWpm],
            ] as const
          ).map(([key, label, pace]) => (
            <div key={key} className="textan-time">
              <p className="textan-time-label">{label}</p>
              <p className="textan-time-value" data-testid={`${key}-time`}>
                {formatDuration(secondsAt(counts.words, pace))}
              </p>
              <NumberField
                id={`${id}-${key}-pace`}
                label={t.time.pace}
                value={pace}
                min={PACE_RANGE.min}
                max={PACE_RANGE.max}
                onCommit={(value) => {
                  if (key === 'reading') session.setReadingWpm(value);
                  else session.setSpeakingWpm(value);
                }}
              />
            </div>
          ))}
        </div>
      </section>
    ),
    limits: (
      <section className="textan-card" aria-labelledby={`${id}-limits`}>
        <h2 id={`${id}-limits`}>{t.limits.title}</h2>
        <fieldset className="textan-choices">
          <legend className="visually-hidden">{t.limits.legend}</legend>
          {LIMIT_CHOICES.map((choice) => (
            <label key={choice}>
              <input
                type="radio"
                name={`${id}-limit`}
                checked={state.limitChoice === choice}
                onChange={() => {
                  session.setLimitChoice(choice);
                }}
              />
              {t.limits.choices[choice]}
            </label>
          ))}
        </fieldset>
        {state.limitChoice === 'custom' && (
          <NumberField
            id={`${id}-custom`}
            label={t.limits.custom}
            value={state.customLimit}
            min={1}
            max={CUSTOM_LIMIT_MAX}
            onCommit={(value) => {
              session.setCustomLimit(value);
            }}
          />
        )}
        <div
          className={`textan-bar textan-bar-${limit.state}`}
          role="meter"
          aria-label={t.limits.meter}
          aria-valuemin={0}
          aria-valuemax={limit.limit}
          aria-valuenow={Math.min(limit.used, limit.limit)}
          aria-valuetext={limitText(t, limit, number)}
        >
          <span style={{ width: `${String(percent)}%` }} />
        </div>
        <p className={`textan-limit-text textan-limit-${limit.state}`} data-testid="limit-text">
          {limitText(t, limit, number)}
        </p>
        {state.limitChoice === 'sms' && <p className="textan-hint">{t.limits.smsNote}</p>}
      </section>
    ),
    words: (
      <section className="textan-card" aria-labelledby={`${id}-words`}>
        <h2 id={`${id}-words`}>{t.words.title}</h2>
        <label className="textan-check">
          <input
            type="checkbox"
            checked={state.ignoreStopWords}
            onChange={(event) => {
              session.setIgnoreStopWords(event.target.checked);
            }}
          />
          {t.words.ignore(t.words.languageName)}
        </label>
        {words.length === 0 ? (
          <p className="textan-hint">{t.words.none}</p>
        ) : (
          <ol className="textan-list" aria-busy={state.busy}>
            {words.slice(0, LISTED_WORDS).map(({ word, count }) => (
              <li key={word}>
                <span>{word}</span>
                <strong>{t.words.times(number(count))}</strong>
              </li>
            ))}
          </ol>
        )}
      </section>
    ),
    phrases: (
      <section className="textan-card" aria-labelledby={`${id}-phrases`}>
        <h2 id={`${id}-phrases`}>{t.phrases.title}</h2>
        <p className="textan-hint">{t.phrases.hint}</p>
        {phrases.length === 0 ? (
          <p className="textan-hint">{empty ? '\u00a0' : t.phrases.none}</p>
        ) : (
          <ol className="textan-list" aria-busy={state.busy}>
            {phrases.slice(0, LISTED_PHRASES).map(({ phrase, count }) => (
              <li key={phrase}>
                <span>{phrase}</span>
                <strong>{t.phrases.times(number(count))}</strong>
              </li>
            ))}
          </ol>
        )}
      </section>
    ),
    duplicates: (
      <section className="textan-card" aria-labelledby={`${id}-duplicates`}>
        <h2 id={`${id}-duplicates`}>{t.duplicates.title}</h2>
        <p className="textan-hint">{t.duplicates.hint}</p>
        {analysis.duplicates.total === 0 ? (
          <p className="textan-hint">{empty ? '\u00a0' : t.duplicates.none}</p>
        ) : (
          <>
            <p className="textan-alert" data-testid="duplicates-total">
              <Icon name="alert" size={18} />
              {t.duplicates.summary(number(analysis.duplicates.total))}
            </p>
            <ul className="textan-duplicates" aria-busy={state.busy}>
              {analysis.duplicates.items.slice(0, LISTED_DUPLICATES).map((found) => (
                <li key={found.start}>
                  <strong>
                    {found.word} {t.duplicates.times(number(found.times))}
                  </strong>
                  <span>…{found.context}…</span>
                </li>
              ))}
            </ul>
            {analysis.duplicates.total > LISTED_DUPLICATES && (
              <p className="textan-hint">
                {t.duplicates.more(number(LISTED_DUPLICATES), number(analysis.duplicates.total))}
              </p>
            )}
          </>
        )}
      </section>
    ),
  };

  return (
    <div className="textan">
      <ToolBand
        toolId={TEXT_ANALYSIS_ID}
        toolName={t.toolName}
        description={t.subtitle}
        icon="chart"
        tint="coral"
      />
      <p className="visually-hidden" role="status">
        {status}
      </p>
      <div className="textan-work">
        <div className="textan-col">
          <section className="textan-card textan-input" aria-labelledby={`${id}-text-label`}>
            <div className="textan-card-head">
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
              <button
                type="button"
                className="button button-small"
                disabled={empty || clipboard === undefined}
                onClick={copy}
              >
                <Icon name={copied ? 'check' : 'copy'} size={16} />
                {copied ? t.copied : t.copy}
              </button>
            </div>
            <textarea
              id={`${id}-text`}
              ref={area}
              className="textan-field"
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
            <p className="textan-error" role="alert">
              <Icon name="alert" size={18} />
              {t.failed[state.failure]}
            </p>
          ) : state.busy ? (
            <p className="textan-busy" role="status">
              <progress aria-label={t.busy} />
              {t.busy}
            </p>
          ) : null}

          {orderOf(state.focus).map((section) => (
            <div key={section} className="textan-slot">
              {sections[section]}
            </div>
          ))}

          <ToolHelp steps={t.help.steps} tips={t.help.tips} />
        </div>
      </div>
    </div>
  );
}

function limitText(
  t: Texts,
  limit: TextAnalysisState['limit'],
  number: (value: number) => string,
): string {
  const used = number(limit.used);
  const max = number(limit.limit);
  if (limit.state === 'over') return t.limits.over(used, max, number(-limit.remaining));
  if (limit.remaining === 0) return t.limits.full(used, max);
  return t.limits.left(used, max, number(limit.remaining));
}
