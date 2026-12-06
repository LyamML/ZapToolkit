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
import {
  CODEGEN_LIMITS,
  TARGET_LANGUAGES,
  type TargetLanguage,
} from '../../engines/codegen/TypeConverter';
import { highlightLines } from '../../engines/json/JsonHighlighter';
import { Icon } from '../../ui/icons';
import { saveFile } from '../../ui/saveFile';
import { useStore } from '../../ui/store';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useFileDrop } from '../../ui/useFileDrop';
import { useNarrow } from '../../ui/useNarrow';
import { CodeEditor } from '../json-workshop/CodeEditor';
import { WorkshopMessages } from '../json-workshop/messages';
import { Banner, Pane, PaneCopy, StatusLine } from '../json-workshop/parts';
import { EditorControl } from '../json-workshop/workshop';
import { failureText, savedFile, writesClasses } from './converter';
import { TYPE_CONVERTER_ID } from './definition';
import { exampleJson } from './example';
import { openConverterFiles } from './openFiles';
import { OptionsPanel } from './OptionsPanel';
import { texts } from './texts';
import { shownFile, type TypeConverterSession } from './TypeConverterSession';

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
  const drawerClose = useRef<HTMLButtonElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const baseId = useId();
  const drawerId = `${baseId}-drawer`;
  const drawerTitle = `${baseId}-drawer-title`;
  const failureId = `${baseId}-failure`;
  const issueId = `${baseId}-issue`;
  const outputId = `${baseId}-output`;
  const tabId = (index: number) => `${baseId}-file-${String(index)}`;

  useEffect(
    () => () => {
      clearTimeout(statusTimer.current);
    },
    [],
  );

  // Another address of the tool (search, link) keeps the page: follow its target.
  const shownPreset = useRef(alias.preset);
  useEffect(() => {
    if (shownPreset.current === alias.preset) return;
    shownPreset.current = alias.preset;
    const target = TARGET_LANGUAGES.find((name) => name === alias.preset);
    if (target !== undefined) session.setTarget(target);
  }, [alias.preset, session]);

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
  const files = output?.files ?? [];
  const separate = files.length > 1;
  const shown = shownFile(state);
  const shownIndex = shown === undefined ? -1 : files.indexOf(shown);
  const outputLanguage = t.languages[output?.target ?? state.target];
  /** The output is no longer that of the text and options: greyed, busy (review of lot 1). */
  const outdated = state.pending || state.stale || output?.target !== state.target;
  /** Copy and save give the code of the language chosen, never that of the one before. */
  const usable = output !== undefined && output.target === state.target;
  const copyable = usable && shown !== undefined;

  function save(): void {
    if (output === undefined || !usable) return;
    const file = savedFile(output);
    saveFile(file.bytes, file.name, file.type);
  }

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    optionsButton.current?.focus();
  }, []);
  const drawerShown = narrow && drawerOpen;

  useEffect(() => {
    if (drawerShown) drawerClose.current?.focus();
  }, [drawerShown]);

  function onDrawerKey(event: KeyboardEvent<HTMLElement>): void {
    if (event.key === 'Escape' && drawerShown) {
      event.preventDefault();
      closeDrawer();
    }
  }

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
  const failureLine = failure === undefined ? '' : failureText(failure, t, locale);
  const issue = state.issue;
  const statusText =
    issue !== undefined
      ? t.status.invalid
      : output === undefined || state.failure !== undefined
        ? ''
        : t.status.valid(output.types, writesClasses(output.target));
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
        accept=".json,application/json"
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
        <Pane title={t.json} action={narrow ? openButton : undefined}>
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
              issue !== undefined ? issueId : '',
            )}
            invalid={issue !== undefined}
            onPasteText={acceptPaste}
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
        <div className="json-bar conv-bar">
          <label className="conv-pick">
            <span className="conv-pick-label">{t.from}</span>
            <span className="json-select">
              <select defaultValue="json">
                <option value="json">{t.json}</option>
              </select>
              <Icon name="chevron-down" size={16} />
            </span>
          </label>
          <label className="conv-pick">
            <span className="conv-pick-label">{t.to}</span>
            <span className="json-select">
              <select
                value={state.target}
                onChange={(event) => {
                  const target = TARGET_LANGUAGES.find((name) => name === event.target.value);
                  if (target !== undefined) session.setTarget(target);
                }}
              >
                <optgroup label={t.typesGroup}>
                  {TARGET_LANGUAGES.map((target) => (
                    <option key={target} value={target}>
                      {t.languages[target]}
                    </option>
                  ))}
                </optgroup>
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
              {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape from the controls inside */}
              <section
                id={drawerId}
                className="json-drawer"
                aria-labelledby={drawerTitle}
                onKeyDown={onDrawerKey}
                hidden={!drawerShown}
              >
                <span className="json-drawer-handle" aria-hidden="true" />
                <div className="json-drawer-head">
                  <h2 id={drawerTitle}>{t.options}</h2>
                  <button
                    ref={drawerClose}
                    type="button"
                    className="icon-button"
                    aria-label={t.close}
                    onClick={closeDrawer}
                  >
                    <Icon name="close" size={18} />
                  </button>
                </div>
                <div className="json-drawer-body">{side}</div>
              </section>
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
                session.replaceText(exampleJson(locale));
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
