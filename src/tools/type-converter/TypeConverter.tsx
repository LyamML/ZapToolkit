import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { highlightCode, type HighlightLanguage } from '../../engines/codegen/CodeHighlighter';
import type {
  DetectedSource,
  SourceLanguage,
  UnsupportedLanguage,
} from '../../engines/codegen/read/SourceDetector';
import {
  CODEGEN_LIMITS,
  TARGET_LANGUAGES,
  targetsFor,
  type TargetLanguage,
} from '../../engines/codegen/TypeConverter';
import { highlightLines, type HighlightToken } from '../../engines/json/JsonHighlighter';
import { Icon } from '../../ui/icons';
import { saveFile } from '../../ui/saveFile';
import { useStore } from '../../ui/store';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useFileDrop } from '../../ui/useFileDrop';
import { useModalDialog } from '../../ui/useModalDialog';
import { useNarrow } from '../../ui/useNarrow';
import { CodeEditor } from '../json-workshop/CodeEditor';
import { WorkshopMessages } from '../json-workshop/messages';
import { Banner, Pane, PaneCopy, StatusLine } from '../json-workshop/parts';
import { EditorControl } from '../json-workshop/workshop';
import { presetOf } from './aliases';
import {
  failureText,
  languageName,
  lossParts,
  savedFile,
  shownNames,
  SHOWN_NAMES,
  writesClasses,
  type ConverterTexts,
} from './converter';
import { TYPE_CONVERTER_ID } from './definition';
import { exampleOf } from './example';
import { openConverterFiles } from './openFiles';
import { OptionsPanel } from './OptionsPanel';
import { texts } from './texts';
import {
  reverseOf,
  shownFile,
  swapPlan,
  type ConverterOutput,
  type TypeConverterSession,
} from './TypeConverterSession';

/** How long "Copied" stays in the status zone. */
const COPIED_MS = 2_000;

const UTF8_MAX_BYTES_PER_CHAR = 3;

/** The UTF-8 size of a pasted text over the limit, without encoding a short one (E3). */
function overLimit(text: string): number | undefined {
  if (text.length * UTF8_MAX_BYTES_PER_CHAR <= CODEGEN_LIMITS.maxBytes) return undefined;
  const bytes = new TextEncoder().encode(text).length;
  return bytes > CODEGEN_LIMITS.maxBytes ? bytes : undefined;
}

function highlighterOf(
  target: TargetLanguage,
): (text: string) => ReturnType<typeof highlightLines> {
  if (target === 'json-schema' || target === 'json-example') return highlightLines;
  const language: HighlightLanguage = target === 'zod' ? 'typescript' : target;
  return (text) => highlightCode(text, language);
}

const HIGHLIGHTERS = Object.fromEntries(
  TARGET_LANGUAGES.map((target) => [target, highlighterOf(target)]),
) as Readonly<Record<TargetLanguage, ReturnType<typeof highlighterOf>>>;

type Highlighter = (text: string) => HighlightToken[][];

/** The colours of the source: JSON, or the language detected or chosen. */
function sourceHighlighter(
  language: SourceLanguage | UnsupportedLanguage | undefined,
): Highlighter {
  switch (language) {
    case 'java':
    case 'typescript':
    case 'kotlin':
    case 'csharp':
    case 'python':
    case 'go':
      return (text) => highlightCode(text, language);
    case 'json':
    case 'json-schema':
    case 'sql':
    case undefined:
      return highlightLines;
  }
}

/** The language of the text as the detection sees it, read or not. */
function detectedLanguage(
  detected: DetectedSource,
): SourceLanguage | UnsupportedLanguage | undefined {
  return detected.kind === 'source' || detected.kind === 'unsupported'
    ? detected.language
    : undefined;
}

/** The sources "From" offers (D-054 § 3). */
const SOURCES: readonly SourceLanguage[] = ['json', 'java', 'typescript', 'json-schema'];

/** The neutral line of a text Zap does not read (mockup, "Language not recognised"). */
function unreadLanguage(detected: DetectedSource, t: ConverterTexts): string {
  if (detected.kind === 'unsupported') return t.unsupported(languageName(detected.language));
  return detected.kind === 'unknown' ? t.unknownLanguage : '';
}

/**
 * What the code read loses (mockup, "Java to TypeScript"): methods by name, annotations,
 * unknown types, unreadable lines; three names at most per group, then "and N more".
 */
function LossLine({
  output,
  t,
}: {
  readonly output: ConverterOutput;
  readonly t: ConverterTexts;
}): React.JSX.Element | null {
  const parts = lossParts(output.losses);
  const carried = [...parts.methods, ...parts.dropped];
  if (
    carried.length === 0 &&
    parts.unknown.length === 0 &&
    parts.lines.length === 0 &&
    parts.unfollowed.length === 0 &&
    parts.missing.length === 0
  ) {
    return null;
  }
  const names = (list: readonly string[]) => {
    const { shown, more } = shownNames(list);
    return (
      <>
        {shown.map((name, index) => (
          <span key={name}>
            {index > 0 && ', '}
            <code>{name}</code>
          </span>
        ))}
        {more > 0 && `, ${t.losses.others(more)}`}
      </>
    );
  };
  const sentences: { readonly key: string; readonly node: React.ReactNode }[] = [];
  if (carried.length > 0) {
    sentences.push({
      key: 'carried',
      node: (
        <>
          {t.losses.notCarried}
          {parts.methods.length > 0 && (
            <>
              {t.losses.methods(parts.methods.length)} ({names(parts.methods)})
              {parts.dropped.length > 0 && ', '}
            </>
          )}
          {parts.dropped.length > 0 && names(parts.dropped)}.
        </>
      ),
    });
  }
  if (parts.unknown.length > 0) {
    sentences.push({
      key: 'unknown',
      node: (
        <>
          {t.losses.unknown(parts.unknown.length)}
          {names(parts.unknown)}.
        </>
      ),
    });
  }
  if (parts.missing.length > 0) {
    sentences.push({
      key: 'missing',
      node: (
        <>
          {t.losses.missing(parts.missing.length)}
          {names(parts.missing)}.
        </>
      ),
    });
  }
  if (parts.unfollowed.length > 0) {
    sentences.push({
      key: 'unfollowed',
      node: (
        <>
          {t.losses.unfollowed(parts.unfollowed.length)}
          {names(parts.unfollowed)}.
        </>
      ),
    });
  }
  if (parts.lines.length > 0) {
    const lines = parts.lines.slice(0, SHOWN_NAMES);
    sentences.push({ key: 'lines', node: t.losses.unreadable(lines) });
  }
  return (
    <p className="conv-loss" role="status">
      <Icon name="info" size={16} />
      <span>
        {sentences.map((sentence, index) => (
          <span key={sentence.key}>
            {index > 0 && ' '}
            {sentence.node}
          </span>
        ))}
      </span>
    </p>
  );
}

/** The ids of the banners that describe the source, or nothing. */
function describedBy(...ids: readonly string[]): string | undefined {
  const joined = ids.filter((id) => id !== '').join(' ');
  return joined === '' ? undefined : joined;
}

export interface TypeConverterProps {
  readonly alias: ToolAlias;
  readonly session: TypeConverterSession;
}

/**
 * The type converter, lot 1 (D-054, D-055): a JSON on the left, its types in the language
 * chosen in "To" on the right, the options of that language in the panel.
 */
export function TypeConverter({ alias, session }: TypeConverterProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const m = useMemo(() => new WorkshopMessages(locale), [locale]);
  const state = useStore(session);
  const narrow = useNarrow();
  const [editor] = useState(() => new EditorControl());
  const [status, setStatus] = useState('');
  const statusTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const optionsButton = useRef<HTMLButtonElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const baseId = useId();
  const drawerId = `${baseId}-drawer`;
  const drawerTitle = `${baseId}-drawer-title`;
  const failureId = `${baseId}-failure`;
  const infoId = `${baseId}-info`;
  const issueId = `${baseId}-issue`;
  const outputId = `${baseId}-output`;
  const swapButton = useRef<HTMLButtonElement>(null);
  const tabId = (index: number) => `${baseId}-file-${String(index)}`;

  useEffect(
    () => () => {
      clearTimeout(statusTimer.current);
    },
    [],
  );

  // Another address of the tool (search, link) keeps the page: follow its direction; one
  // from code opens the example of its source unless that source is already shown.
  const shownPreset = useRef(alias.preset);
  useEffect(() => {
    if (shownPreset.current === alias.preset) return;
    shownPreset.current = alias.preset;
    const preset = presetOf(alias.preset);
    if (preset === undefined) return;
    const wanted = preset.source ?? 'json';
    if (session.getState().source !== wanted) {
      session.replaceText(exampleOf(wanted, locale), wanted);
    }
    session.setTarget(preset.target);
  }, [alias.preset, session, locale]);

  const copy = useCallback(
    (text: string) => {
      void navigator.clipboard.writeText(text).then(
        () => {
          clearTimeout(statusTimer.current);
          setStatus(t.copied);
          statusTimer.current = setTimeout(() => {
            setStatus('');
          }, COPIED_MS);
        },
        () => undefined,
      );
    },
    [t.copied],
  );

  const acceptPaste = useCallback(
    (text: string) => {
      const bytes = overLimit(text);
      if (bytes === undefined) return true;
      session.showNotice({ code: 'too-large', bytes });
      return false;
    },
    [session],
  );

  function onFileInput(event: ChangeEvent<HTMLInputElement>): void {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    void openConverterFiles(files, session);
  }

  const drop = useFileDrop((files) => void openConverterFiles(files, session), false);

  const output = state.output;
  const source = state.source;
  const sourceName = source === undefined ? undefined : languageName(source);
  const files = output?.files ?? [];
  const separate = files.length > 1;
  const shown = shownFile(state);
  const shownIndex = shown === undefined ? -1 : files.indexOf(shown);
  const outputLanguage = t.languages[output?.target ?? state.target];
  /** The output is no longer that of the text and options: greyed, busy (review of lot 1). */
  const outdated =
    state.pending ||
    state.stale ||
    output?.target !== state.target ||
    output.source !== state.source;
  /** Copy and save give the code of the language chosen, never that of the one before. */
  const usable =
    output !== undefined && output.target === state.target && output.source === state.source;
  const copyable = usable && shown !== undefined;

  function save(): void {
    if (output === undefined || !usable) return;
    const file = savedFile(output);
    saveFile(file.bytes, file.name, file.type);
  }

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
  }, []);
  const drawerShown = narrow && drawerOpen;

  const drawerDialog = useModalDialog({ open: drawerShown, onClose: closeDrawer });

  function onFileTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
    const last = files.length - 1;
    const next =
      event.key === 'ArrowRight'
        ? (index + 1) % files.length
        : event.key === 'ArrowLeft'
          ? (index - 1 + files.length) % files.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : undefined;
    if (next !== undefined) {
      event.preventDefault();
      const file = files[next];
      if (file !== undefined) session.selectFile(file.name);
      tabRefs.current[next]?.focus();
    }
  }

  const failure = state.failure ?? state.notice;
  const failureLine =
    failure === undefined ? '' : failureText(failure, t, locale, sourceName ?? t.json);
  const position = state.failure?.code === 'invalid-source' ? state.failure.position : undefined;
  const infoLine = source === undefined ? unreadLanguage(state.detected, t) : '';
  const issue = state.issue;
  const statusText =
    issue !== undefined
      ? t.status.invalid
      : output === undefined || state.failure !== undefined
        ? ''
        : output.counts !== undefined
          ? t.status.read(languageName(output.source), output.counts)
          : t.status.valid(output.types, writesClasses(output.target));

  // ⇄ (spec A13): the reverse of the direction shown, when Zap reads what it writes.
  const plan = swapPlan(state);
  const reverse = source === undefined ? undefined : reverseOf({ source, target: state.target });
  const targetName = t.languages[state.target];
  // A fixed name; the title says where it goes, or why it cannot.
  const swapTitle =
    sourceName === undefined
      ? t.swapName
      : reverse === undefined
        ? t.swapUnavailable(targetName)
        : // The target ⇄ gives, by its name in "To": "Java to Example JSON".
          t.swap(targetName, t.languages[reverse.target]);

  function swap(): void {
    if (plan === undefined) return;
    // One edit of the browser first, so that Ctrl Z in the source brings the old text back.
    editor.replace(plan.text);
    session.applySwap(plan);
    // On a phone the editor took the focus: give it back to the button, which stays put.
    if (narrow) swapButton.current?.focus();
  }

  const shownSource = source ?? detectedLanguage(state.detected);
  const highlightSource = useMemo(() => sourceHighlighter(shownSource), [shownSource]);
  const targets = targetsFor(source ?? 'json');
  const typeTargets = targets.filter((target) => target !== 'json-example');
  const detectedShown = source !== undefined && !state.sourceChosen;
  const statusRight = state.stale
    ? t.status.lastValid
    : separate
      ? t.status.zip(files.length)
      : undefined;
  const saveLabel = separate ? t.saveZip : t.save;
  const saveIcon = separate ? 'zip' : 'download';
  const outputName = shown?.name.split('/').pop() ?? '';

  const outputEditor = (
    <CodeEditor
      value={shown?.content ?? ''}
      label={separate ? outputName : t.outputLabel(outputLanguage)}
      wrap={narrow}
      highlight={HIGHLIGHTERS[output?.target ?? state.target]}
    />
  );

  const openButton = (
    <label
      className={narrow ? 'icon-button' : 'btn btn-ghost btn-small json-open'}
      aria-label={narrow ? t.openFile : undefined}
    >
      <input
        type="file"
        accept=".json,.java,.ts,application/json"
        className="visually-hidden"
        onChange={onFileInput}
      />
      <Icon name="folder" size={18} />
      {!narrow && <span className="json-bar-text">{t.open}</span>}
    </label>
  );

  const stage = (
    <div className="json-stage">
      {failureLine !== '' && <Banner id={failureId}>{failureLine}</Banner>}
      {position !== undefined && (
        <Banner
          id={issueId}
          title={m.position(position)}
          actions={
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => {
                editor.goToLine(position.line);
              }}
            >
              {t.goTo}
            </button>
          }
        >
          {t.failures.invalidSource}
        </Banner>
      )}
      {issue !== undefined && (
        <Banner
          id={issueId}
          title={m.position(issue)}
          actions={
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => {
                editor.select(issue.offset, Math.max(issue.length, 0));
              }}
            >
              {t.goTo}
            </button>
          }
        >
          {m.issue(issue)}
        </Banner>
      )}
      <div className="json-split">
        <Pane title={sourceName ?? t.sourceLabel} action={narrow ? openButton : undefined}>
          {infoLine !== '' && (
            <div className="conv-info-banner" id={infoId} role="status">
              <p>{infoLine}</p>
            </div>
          )}
          <CodeEditor
            control={editor}
            value={state.text}
            onChange={(text) => {
              session.setText(text);
            }}
            label={t.sourceLabel}
            wrap={narrow}
            underline={issue}
            describedBy={describedBy(
              failureLine !== '' ? failureId : '',
              issue !== undefined || position !== undefined ? issueId : '',
              infoLine !== '' ? infoId : '',
            )}
            invalid={issue !== undefined || position !== undefined}
            onPasteText={acceptPaste}
            highlight={highlightSource}
          />
        </Pane>
        <div className={`json-pane conv-output${outdated ? ' is-stale' : ''}`} aria-busy={outdated}>
          <div className="json-pane-head">
            {separate ? (
              <div className="conv-file-tabs" role="tablist" aria-label={t.files}>
                {files.map((file, index) => {
                  const name = file.name.split('/').pop() ?? file.name;
                  const selected = file === shown;
                  return (
                    <button
                      key={file.name}
                      id={tabId(index)}
                      aria-controls={outputId}
                      ref={(element) => {
                        tabRefs.current[index] = element;
                      }}
                      type="button"
                      role="tab"
                      className="conv-file-tab"
                      aria-selected={selected}
                      tabIndex={selected ? 0 : -1}
                      title={file.name}
                      onKeyDown={(event) => {
                        onFileTabKey(event, index);
                      }}
                      onClick={() => {
                        session.selectFile(file.name);
                      }}
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span>{outputLanguage}</span>
            )}
            <PaneCopy
              label={separate ? t.copyFile(outputName) : t.copy}
              disabled={!copyable}
              onClick={() => {
                if (copyable) copy(shown.content);
              }}
            />
          </div>
          {separate ? (
            <div
              id={outputId}
              className="conv-file-panel"
              role="tabpanel"
              aria-labelledby={tabId(shownIndex)}
            >
              {outputEditor}
            </div>
          ) : (
            outputEditor
          )}
          {output !== undefined && usable && <LossLine output={output} t={t} />}
        </div>
      </div>
      <StatusLine text={statusText} bad={issue !== undefined} right={statusRight} />
    </div>
  );

  const side = <OptionsPanel session={session} state={state} t={t} />;

  return (
    <>
      <div className={`json-tool conv-tool${narrow ? ' has-bottom' : ''}`}>
        <ToolBand
          toolId={TYPE_CONVERTER_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="convert"
          tint="green"
        />
        <p className="visually-hidden" role="status">
          {status}
        </p>
        <div
          className={`json-bar conv-bar${
            targetName.length >= (sourceName?.length ?? 0) ? ' is-wide-to' : ' is-wide-from'
          }`}
        >
          <label className="conv-pick">
            <span className="conv-pick-label">{t.from}</span>
            <span
              className={`json-select${detectedShown ? ' has-pill' : ''}${
                source === undefined ? ' is-empty' : ''
              }`}
            >
              <select
                value={source ?? ''}
                aria-label={
                  detectedShown && sourceName !== undefined ? t.fromLabel(sourceName) : undefined
                }
                onChange={(event) => {
                  const chosen = SOURCES.find((name) => name === event.target.value);
                  if (chosen !== undefined) session.setSource(chosen);
                }}
              >
                {source === undefined && (
                  <option value="" disabled>
                    {t.choose}
                  </option>
                )}
                {SOURCES.map((name) => (
                  <option key={name} value={name}>
                    {languageName(name)}
                  </option>
                ))}
              </select>
              {detectedShown && (
                <small className="conv-detected" aria-hidden="true">
                  <Icon name="check" size={14} />
                  <span className="conv-detected-text">{t.detected}</span>
                </small>
              )}
              <Icon name="chevron-down" size={16} />
            </span>
          </label>
          <button
            type="button"
            className="icon-button icon-button-outlined conv-swap"
            ref={swapButton}
            aria-label={t.swapName}
            title={swapTitle}
            aria-disabled={plan === undefined}
            onClick={swap}
          >
            <Icon name="swap" size={18} />
          </button>
          <label className="conv-pick">
            <span className="conv-pick-label">{t.to}</span>
            <span className="json-select">
              <select
                value={state.target}
                onChange={(event) => {
                  const target = targets.find((name) => name === event.target.value);
                  if (target !== undefined) session.setTarget(target);
                }}
              >
                <optgroup label={t.typesGroup}>
                  {typeTargets.map((target) => (
                    <option key={target} value={target}>
                      {t.languages[target]}
                    </option>
                  ))}
                </optgroup>
                {targets.includes('json-example') && (
                  <optgroup label={t.dataGroup}>
                    <option value="json-example">{t.languages['json-example']}</option>
                  </optgroup>
                )}
              </select>
              <Icon name="chevron-down" size={16} />
            </span>
          </label>
          {!narrow && (
            <>
              <span className="json-spacer" />
              {openButton}
              <button
                type="button"
                className="btn btn-ghost btn-small"
                disabled={!copyable}
                onClick={() => {
                  if (copyable) copy(shown.content);
                }}
              >
                <Icon name="copy" size={18} />
                <span className="json-bar-text">{t.copy}</span>
              </button>
              <button
                type="button"
                className="btn btn-accent btn-small"
                disabled={!usable}
                onClick={save}
              >
                <Icon name={saveIcon} size={18} />
                <span className="json-bar-text">{saveLabel}</span>
              </button>
            </>
          )}
        </div>
        <div className={`json-panel${drop.dragging ? ' is-dragging' : ''}`} {...drop.handlers}>
          {narrow ? (
            <>
              {stage}
              <dialog
                ref={drawerDialog}

                id={drawerId}
                className="json-drawer"
                aria-labelledby={drawerTitle}
              >
                <span className="json-drawer-handle" aria-hidden="true" />
                <div className="json-drawer-head">
                  <h2 id={drawerTitle}>{t.options}</h2>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={t.close}
                    onClick={closeDrawer}
                  >
                    <Icon name="close" size={18} />
                  </button>
                </div>
                <div className="json-drawer-body">{side}</div>
              </dialog>
            </>
          ) : (
            <div className="json-work">
              {stage}
              <aside className="json-side" aria-label={t.options}>
                {side}
              </aside>
            </div>
          )}
        </div>
        {narrow && (
          <div className="json-bottom">
            <button
              ref={optionsButton}
              type="button"
              className="btn btn-ghost"
              aria-expanded={drawerShown}
              aria-controls={drawerId}
              onClick={() => {
                setDrawerOpen((open) => !open);
              }}
            >
              <Icon name="sliders" size={18} />
              {t.options}
            </button>
            <button type="button" className="btn btn-accent" disabled={!usable} onClick={save}>
              <Icon name={saveIcon} size={18} />
              {saveLabel}
            </button>
          </div>
        )}
      </div>
      <div className="json-help">
        <ToolHelp
          steps={t.help.steps}
          tips={t.help.tips}
          action={
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => {
                session.replaceText(exampleOf(source ?? 'json', locale), source ?? 'json');
              }}
            >
              {t.help.example}
            </button>
          }
        />
      </div>
    </>
  );
}
