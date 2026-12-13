import { useCallback, useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from 'react';

import {
  converterHandoff,
  csvWorkshopHandoff,
  workshopHandoff,
  type TextHandoff,
} from '../../app/handoff/TextHandoff';
import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { Link } from '../../app/router/Link';
import { DATA_LIMITS } from '../../engines/data/DataLimits';
import { DataExamples } from '../../engines/data/DataExamples';
import {
  DATA_FORMATS,
  OPEN_EXTENSIONS,
  formatInfo,
  isDataFormat,
  isPairAllowed,
} from '../../engines/data/DataFormat';
import { DataOutputName } from '../../engines/data/DataOutputName';
import type { SourceEncoding } from '../../engines/data/text/TextDecoding';
import { utf8Length } from '../../engines/json/JsonParser';
import { LineIndex } from '../../engines/json/LineIndex';
import { Icon } from '../../ui/icons';
import { saveFile } from '../../ui/saveFile';
import { useStore } from '../../ui/store';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useFileDrop } from '../../ui/useFileDrop';
import { useModalDialog } from '../../ui/useModalDialog';
import { useNarrow } from '../../ui/useNarrow';
import { CodeEditor } from '../json-workshop/CodeEditor';
import { Banner, Pane, PaneCopy, StatusLine } from '../json-workshop/parts';
import { EditorControl } from '../json-workshop/workshop';
import { presetOf, presetWrite } from './aliases';
import { DATA_FORMATS_ID } from './definition';
import {
  isSavable,
  isUsable,
  swapPlan,
  type DataState,
  type DataFormatsSession,
} from './DataFormatsSession';
import { highlighterOf } from './highlight';
import { LossLine } from './LossLine';
import { failureText, invalidSource, realLosses, type DataTexts } from './messages';
import { openDataFiles } from './openFiles';
import { OptionsPanel } from './OptionsPanel';
import { SaveMenu, type MenuEntry } from './SaveMenu';
import { texts } from './texts';

/** How long "Copied" stays in the status zone. */
const COPIED_MS = 2_000;

const UTF8_MAX_BYTES_PER_CHAR = 3;

/** The UTF-8 size of a pasted text over the limit, without encoding a short one (E3). */
function overLimit(text: string): number | undefined {
  if (text.length * UTF8_MAX_BYTES_PER_CHAR <= DATA_LIMITS.maxBytes) return undefined;
  const bytes = utf8Length(text);
  return bytes > DATA_LIMITS.maxBytes ? bytes : undefined;
}

function countLines(text: string): number {
  let lines = text === '' ? 0 : 1;
  for (let at = text.indexOf('\n'); at !== -1; at = text.indexOf('\n', at + 1)) {
    if (at < text.length - 1) lines += 1;
  }
  return lines;
}

const ENCODING_NAMES: Readonly<Record<SourceEncoding, string>> = {
  'utf-8': 'UTF-8',
  'utf-16le': 'UTF-16',
  'utf-16be': 'UTF-16',
  'windows-1252': 'Windows-1252',
};

function plainLines(text: string): { kind: 'plain'; text: string }[][] {
  return text.split('\n').map((line) => (line === '' ? [] : [{ kind: 'plain', text: line }]));
}

/** The left and right parts of the status line (spec 3). */
function statusOf(
  state: DataState,
  t: DataTexts,
): { readonly left: string; readonly bad: boolean; readonly right: string | undefined } {
  const { output, failure, from } = state;
  const fromName = from === undefined ? '' : formatInfo(from).name;
  if (state.text.trim() === '') return { left: t.status.empty, bad: false, right: undefined };
  // A text refused for its size (E3) was not taken: the line must not describe it.
  if (state.notice?.code === 'too-large') return { left: '', bad: false, right: undefined };
  if (failure?.code === 'invalid-source') {
    return { left: t.status.invalid(fromName), bad: true, right: t.status.stale };
  }
  if (failure?.code === 'unknown-format') {
    return { left: t.status.unknown, bad: true, right: undefined };
  }
  const stale = state.stale ? t.status.stale : undefined;
  if (output === undefined) return { left: '', bad: false, right: stale };
  const { stats } = output;
  const name = formatInfo(output.from).name;
  const left = formatInfo(output.from).delimited
    ? t.status.delimited(name, stats.rows ?? 0, stats.columns ?? 0)
    : output.from === 'xml'
      ? t.status.xml(stats.elements ?? 0, stats.depth)
      : output.from === 'yaml'
        ? t.status.yaml(stats.documents ?? 1)
        : t.status.valid(name, stats.depth);
  if (stale !== undefined) return { left, bad: false, right: stale };
  const parts: string[] = [];
  if (stats.delimiter !== undefined) {
    const shown = stats.delimiter === '\t' ? t.delimiters['\t'].toLowerCase() : stats.delimiter;
    parts.push(t.status.delimiter(shown, stats.delimiterDetected === true));
  }
  parts.push(ENCODING_NAMES[state.sourceEncoding]);
  parts.push(t.status.written(formatInfo(output.to).name, countLines(output.text)));
  return { left, bad: false, right: parts.join(' · ') };
}

/** The ids of the banners that describe the source, or nothing. */
function describedBy(...ids: readonly string[]): string | undefined {
  const joined = ids.filter((id) => id !== '').join(' ');
  return joined === '' ? undefined : joined;
}

/** Above this size the old text is not kept for Ctrl Z: putting it back in the field is slow. */
const UNDOABLE_LIMIT = 512 * 1024;

export interface DataFormatsProps {
  readonly alias: ToolAlias;
  readonly session: DataFormatsSession;
}

/**
 * The data formats tool (D-065): a text in one format on the left, the same data in the
 * format chosen in « Vers » on the right, the settings of both in the panel.
 */
export function DataFormats({ alias, session }: DataFormatsProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const narrow = useNarrow();
  const [editor] = useState(() => new EditorControl());
  const [status, setStatus] = useState('');
  const statusTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const optionsButton = useRef<HTMLButtonElement>(null);
  const swapButton = useRef<HTMLButtonElement>(null);
  const baseId = useId();
  const drawerId = `${baseId}-drawer`;
  const drawerTitle = `${baseId}-drawer-title`;
  const failureId = `${baseId}-failure`;
  const issueId = `${baseId}-issue`;
  const infoId = `${baseId}-info`;

  useEffect(
    () => () => {
      clearTimeout(statusTimer.current);
    },
    [],
  );

  // Another address of the tool (search, link) keeps the page: follow its two formats.
  const shownPreset = useRef(alias.preset);
  useEffect(() => {
    if (shownPreset.current === alias.preset) return;
    shownPreset.current = alias.preset;
    const preset = presetOf(alias.preset);
    if (preset !== undefined) session.applyPreset(preset, locale, presetWrite(alias.preset));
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
      session.showNotice({
        code: 'too-large',
        details: { bytes, limit: DATA_LIMITS.maxBytes },
      });
      return false;
    },
    [session],
  );

  function onFileInput(event: ChangeEvent<HTMLInputElement>): void {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    void openDataFiles(files, session);
  }

  const drop = useFileDrop((files) => void openDataFiles(files, session), false);

  const { output, from, to, failure, notice } = state;
  const fromName = from === undefined ? undefined : formatInfo(from).name;
  const toInfo = formatInfo(to);
  const usable = isUsable(state);
  const savable = isSavable(state);
  // Last valid version (E2): Copy and Save keep working on it, under its own format.
  const shownTo = output !== undefined && state.stale ? output.to : to;
  const shownInfo = formatInfo(shownTo);
  const shownName = shownInfo.name;
  const outdated = state.pending || state.stale || output?.from !== from || output?.to !== to;
  // The text shown is the text written, without the invisible BOM an Excel file starts with.
  const shown = useMemo(() => output?.text.replace(/^\u{feff}/u, '') ?? '', [output]);
  const hasBom = output?.text.startsWith('\u{feff}') ?? false;
  const outputName = DataOutputName.for(
    state.fileName,
    locale === 'fr' ? 'donnees' : 'data',
    shownTo,
  );

  function save(withBom: boolean): void {
    if (!savable) return;
    const text = withBom || hasBom ? `\u{feff}${shown}` : shown;
    saveFile(new TextEncoder().encode(text), outputName, `${shownInfo.mimeType};charset=utf-8`);
  }

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
  }, []);
  const drawerShown = narrow && drawerOpen;

  const drawerDialog = useModalDialog({ open: drawerShown, onClose: closeDrawer });

  const invalid = failure === undefined ? undefined : invalidSource(failure, t, locale);
  const failureLine =
    failure === undefined || failure.code === 'unknown-format'
      ? ''
      : failureText(failure, t, locale, fromName ?? '');
  const noticeLine = notice === undefined ? '' : failureText(notice, t, locale, fromName ?? '');
  const infoLine = failure?.code === 'unknown-format' ? t.notRecognised : '';
  const bar = statusOf(state, t);

  // A file, an example or "Clear" replaces the source as one edit, so that Ctrl Z brings it back.
  useEffect(
    () =>
      session.onReplace((text) => {
        if (text.length <= UNDOABLE_LIMIT) editor.replace(text);
      }),
    [session, editor],
  );

  // ⇄ (A2): the formats swapped, when the output is that of the text.
  const plan = swapPlan(state);
  const toName = toInfo.name;
  const swapLabel = fromName === undefined ? t.swapNothing : t.swapName(toName, fromName);

  function swap(): void {
    if (plan === undefined) return;
    // One edit of the browser first, so that Ctrl Z in the source brings the old text back.
    editor.replace(plan.text);
    session.applySwap(plan);
    if (narrow) swapButton.current?.focus();
  }

  function goToError(line: number, column: number): void {
    const offset = new LineIndex(state.text).startOf(line) + Math.max(0, column - 1);
    editor.select(offset, 0);
  }

  const detectedShown = from !== undefined && state.chosen === undefined;
  const highlightSource = useMemo(
    () =>
      highlighterOf(from ?? 'json', output?.from === from ? output?.stats.delimiter : undefined),
    [from, output],
  );
  const plainSource = from === undefined ? plainLines : highlightSource;
  const outFormat = output?.to ?? to;
  const outDelimiter =
    outFormat === 'csv' || outFormat === 'tsv' ? state.write[outFormat].delimiter : undefined;
  const highlightOutput = useMemo(
    () => highlighterOf(outFormat, outDelimiter),
    [outFormat, outDelimiter],
  );

  const saveEntries: MenuEntry[] = [
    {
      key: 'save',
      label: t.saveAs(shownInfo.extension),
      hint: outputName,
      onSelect: () => {
        save(false);
      },
    },
    ...(shownInfo.delimited
      ? [
          {
            key: 'bom',
            label: t.saveBom,
            hint: t.saveBomHint,
            onSelect: () => {
              save(true);
            },
          },
        ]
      : []),
    {
      key: 'copy',
      label: t.copyText,
      onSelect: () => {
        if (savable) copy(shown);
      },
    },
  ];

  const sourceActions = narrow ? (
    <>
      <label className="icon-button json-open" aria-label={t.openFile}>
        <input
          type="file"
          accept={OPEN_EXTENSIONS.join(',')}
          className="visually-hidden"
          onChange={onFileInput}
        />
        <Icon name="folder" size={18} />
      </label>
      <button
        type="button"
        className="icon-button"
        aria-label={t.clear}
        onClick={() => {
          session.clear();
        }}
      >
        <Icon name="trash" size={18} />
      </button>
    </>
  ) : (
    <>
      <label className="json-text-button json-open">
        <input
          type="file"
          accept={OPEN_EXTENSIONS.join(',')}
          className="visually-hidden"
          onChange={onFileInput}
        />
        <Icon name="folder" size={16} />
        {t.open}
      </label>
      <button
        type="button"
        className="json-text-button"
        onClick={() => {
          session.clear();
        }}
      >
        <Icon name="trash" size={16} />
        {t.clear}
      </button>
    </>
  );

  /** Hands a text to another tool; one too large for the storage stays here, said so. */
  function pass(handoff: TextHandoff, text: string): boolean {
    if (handoff.offer(text)) return true;
    session.showNotice({ code: 'too-big-to-pass' });
    return false;
  }

  const showLinks = savable && shownTo === 'json';
  // A table in the source: the CSV workshop sorts, filters and checks it (spec of the workshop, § 2.7).
  const tableSource = (from === 'csv' || from === 'tsv') && state.text.trim() !== '';
  const links =
    showLinks || tableSource ? (
      <>
        {tableSource && (
          <Link
            to="/data/csv"
            className="json-text-button is-link"
            aria-label={t.csvWorkshopName}
            onNavigate={() => pass(csvWorkshopHandoff, state.text)}
          >
            {t.csvWorkshop}
            <Icon name="external" size={14} />
          </Link>
        )}
        {showLinks && (
          <>
            <Link
              to="/data/json"
              className="json-text-button is-link"
              aria-label={t.workshopName}
              onNavigate={() => pass(workshopHandoff, shown)}
            >
              {t.workshop}
              <Icon name="external" size={14} />
            </Link>
            <Link
              to="/developer/convert"
              className="json-text-button is-link"
              aria-label={t.typesName}
              onNavigate={() => pass(converterHandoff, shown)}
            >
              {t.types}
              <Icon name="external" size={14} />
            </Link>
          </>
        )}
      </>
    ) : null;

  const pill =
    !usable || output === undefined
      ? null
      : realLosses(output.losses).length > 0
        ? { text: t.pill.losses(realLosses(output.losses).length), warn: true }
        : toInfo.delimited && output.rows !== undefined && output.columns !== undefined
          ? { text: t.pill.table(output.rows, output.columns), warn: false }
          : { text: t.pill.valid(toName), warn: false };

  const stage = (
    <div className="json-stage">
      <div className="json-split">
        <Pane title={fromName ?? t.sourceLabel} action={sourceActions}>
          {invalid !== undefined && (
            <Banner
              id={issueId}
              title={invalid.title}
              actions={
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={() => {
                    goToError(invalid.line, invalid.column);
                  }}
                >
                  {t.goTo}
                </button>
              }
            >
              {invalid.text}
            </Banner>
          )}
          {failureLine !== '' && invalid === undefined && (
            <Banner id={failureId}>{failureLine}</Banner>
          )}
          {noticeLine !== '' && (
            <Banner id={`${baseId}-notice`} alert={false}>
              {noticeLine}
            </Banner>
          )}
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
            underline={
              invalid === undefined
                ? undefined
                : { line: invalid.line, column: invalid.column, length: 1 }
            }
            describedBy={describedBy(
              failureLine !== '' ? failureId : '',
              invalid === undefined ? '' : issueId,
              infoLine !== '' ? infoId : '',
            )}
            invalid={invalid !== undefined}
            onPasteText={acceptPaste}
            highlight={plainSource}
          />
        </Pane>
        <div className={`json-pane conv-output${outdated ? ' is-stale' : ''}`} aria-busy={outdated}>
          <div className="json-pane-head">
            <span>{shownName}</span>
            {state.stale && <small className="data-stale-tag">{t.lastValid}</small>}
            {pill !== null && (
              <p className={`data-pill${pill.warn ? ' is-warn' : ''}`}>{pill.text}</p>
            )}
            {narrow && (
              <PaneCopy
                label={t.copyOutput(shownName)}
                disabled={!savable}
                onClick={() => {
                  if (savable) copy(shown);
                }}
              />
            )}
          </div>
          <CodeEditor
            value={shown}
            label={t.outputLabel(shownName)}
            wrap={narrow}
            highlight={highlightOutput}
          />
          {links !== null && <div className="data-links">{links}</div>}
          {output !== undefined && usable && output.losses.length > 0 && (
            <LossLine
              losses={output.losses}
              t={t}
              onSeeLine={(line) => {
                editor.goToLine(line);
              }}
            />
          )}
        </div>
      </div>
      <StatusLine text={bar.left} bad={bar.bad} right={bar.right} />
    </div>
  );

  const side = <OptionsPanel session={session} state={state} t={t} />;

  return (
    <>
      <div className={`json-tool conv-tool data-tool${narrow ? ' has-bottom' : ''}`}>
        <ToolBand
          toolId={DATA_FORMATS_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="table"
          tint="green"
        />
        <p className="visually-hidden" role="status">
          {status}
        </p>
        <div className="json-bar conv-bar">
          <label className="conv-pick">
            <span className="conv-pick-label">{t.from}</span>
            <span
              className={`json-select${detectedShown ? ' has-pill' : ''}${
                from === undefined ? ' is-empty' : ''
              }`}
            >
              <select
                value={from ?? ''}
                aria-label={
                  detectedShown && fromName !== undefined ? t.fromLabel(fromName) : undefined
                }
                onChange={(event) => {
                  const chosen = event.target.value;
                  if (isDataFormat(chosen)) session.setFrom(chosen, locale);
                }}
              >
                {from === undefined && (
                  <option value="" disabled>
                    {t.choose}
                  </option>
                )}
                {DATA_FORMATS.map((format) => (
                  <option key={format} value={format}>
                    {formatInfo(format).name}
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
            aria-label={swapLabel}
            title={plan === undefined ? t.swapNothing : t.swapTitle(toName, fromName ?? '')}
            aria-disabled={plan === undefined}
            onClick={swap}
          >
            <Icon name="swap" size={18} />
          </button>
          <label className="conv-pick">
            <span className="conv-pick-label">{t.to}</span>
            <span className="json-select">
              <select
                value={to}
                onChange={(event) => {
                  const chosen = event.target.value;
                  if (isDataFormat(chosen)) session.setTo(chosen);
                }}
              >
                {DATA_FORMATS.map((format) => {
                  const allowed = from === undefined || isPairAllowed(from, format);
                  return (
                    <option
                      key={format}
                      value={format}
                      disabled={!allowed}
                      title={allowed ? undefined : t.sameFormat}
                    >
                      {formatInfo(format).name}
                    </option>
                  );
                })}
              </select>
              <Icon name="chevron-down" size={16} />
            </span>
          </label>
          {!narrow && (
            <>
              <span className="json-spacer" />
              <button
                type="button"
                className="btn btn-ghost btn-small"
                disabled={!savable}
                onClick={() => {
                  if (savable) copy(shown);
                }}
              >
                <Icon name={status === t.copied ? 'check' : 'copy'} size={18} />
                <span className="json-bar-text">{status === t.copied ? t.copied : t.copy}</span>
              </button>
              <SaveMenu
                label={t.save}
                className="btn btn-accent btn-small"
                disabled={!savable}
                entries={saveEntries}
              />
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
            <SaveMenu
              label={t.save}
              className="btn btn-accent"
              disabled={!savable}
              entries={saveEntries}
              above
            />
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
                session.replaceText(DataExamples.for(from ?? 'csv', locale));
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
