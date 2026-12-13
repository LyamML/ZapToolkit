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
import { Base64Codec } from '../../engines/encoding/Base64';
import {
  CODEC_GROUPS,
  ENCODING_LIMITS,
  isCodecId,
  type CodecGroup,
  type CodecId,
} from '../../engines/encoding/EncodingTypes';
import { FileSignature } from '../../engines/encoding/FileSignature';
import { Utf8 } from '../../engines/encoding/Utf8';
import { Icon } from '../../ui/icons';
import { saveFile } from '../../ui/saveFile';
import { useStore } from '../../ui/store';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useFileDrop } from '../../ui/useFileDrop';
import { useModalDialog } from '../../ui/useModalDialog';
import { useNarrow } from '../../ui/useNarrow';
import { Banner, Segmented, StatusLine } from '../json-workshop/parts';
import { EditorControl } from '../json-workshop/workshop';
import { presetOf, type EncoderTab } from './aliases';
import { CodecOptions, hasOptions } from './CodecOptions';
import { ENCODER_ID } from './definition';
import {
  codecOf,
  isCurrent,
  isSavable,
  type EncoderFile,
  type EncoderSession,
  type EncoderState,
} from './EncoderSession';
import { FileCard } from './FileCard';
import { faultRange, faultText, noteText, noticeText, statusText } from './messages';
import { TextInput } from './TextInput';
import { TextOutput } from './TextOutput';
import { texts, type EncoderTexts } from './texts';

/** How long "Copied" stays in the status zone. */
const COPIED_MS = 2_000;

/** Above this size the old text is not kept for Ctrl Z: putting it back in the field is slow. */
const UNDOABLE_LIMIT = 512 * 1024;

/** The logo of Zap, served by Zap: the example of the File tab (spec 2.5). */
export const EXAMPLE_FILE = { path: '/exemples/logo-zap.png', name: 'logo-zap.png' };

const GROUPS: readonly CodecGroup[] = ['bytes', 'characters', 'web', 'letters'];

const TABS: readonly EncoderTab[] = ['text', 'file'];

/** The bytes of a file, without any request: read by the browser. */
async function readFile(file: File): Promise<EncoderFile> {
  return { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), type: file.type };
}

/** The title of a pane: « Texte », or the name of the coding. */
function codingName(codec: CodecId, t: EncoderTexts): string {
  return t.paneNames[codec] ?? t.codecs[codec];
}

/**
 * What Copy and Save act on: the output shown, or nothing. The text to copy is made at the
 * click: the Base64 of a decoded file of 20 MB is not written again at each render.
 */
interface Shown {
  readonly copy: (() => string) | undefined;
  readonly save: (() => void) | undefined;
}

function shownOf(state: EncoderState): Shown {
  const { output } = state;
  if (output === undefined || !isSavable(state)) return { copy: undefined, save: undefined };
  if (output.kind === 'file') {
    const extension = output.detected?.extension ?? 'bin';
    return {
      copy: () => Base64Codec.write(output.bytes, false),
      save: () => {
        saveFile(
          output.bytes,
          `decoded.${extension}`,
          output.detected?.mime ?? 'application/octet-stream',
        );
      },
    };
  }
  const text = output.kind === 'text' ? output.text : output.hex;
  const name = output.direction === 'encode' ? 'encode.txt' : 'decode.txt';
  return {
    copy: () => text,
    save: () => {
      saveFile(new TextEncoder().encode(text), name, 'text/plain;charset=utf-8');
    },
  };
}

export interface EncoderProps {
  readonly alias: ToolAlias;
  readonly session: EncoderSession;
}

/**
 * The encoder (spec encoder.md): the input on the left, its coding on the right, the coding,
 * the direction and its options above them; a File tab for Base64 and data URIs.
 */
export function Encoder({ alias, session }: EncoderProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const narrow = useNarrow();
  const [editor] = useState(() => new EditorControl());
  const [status, setStatus] = useState('');
  const statusTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const baseId = useId();
  const drawerId = `${baseId}-drawer`;
  const drawerTitle = `${baseId}-drawer-title`;
  const faultId = `${baseId}-fault`;
  const panelId = `${baseId}-panel`;
  const tabRefs = useRef(new Map<EncoderTab, HTMLButtonElement>());
  const chooseInput = useRef<HTMLInputElement>(null);
  const chooseOtherInput = useRef<HTMLInputElement>(null);
  /** Where the focus goes once the file chosen, or removed, is on screen. */
  const focusAfterFile = useRef<'card' | 'drop' | undefined>(undefined);

  useEffect(
    () => () => {
      clearTimeout(statusTimer.current);
    },
    [],
  );

  // Another address of the tool (search, link) keeps the page: follow its coding.
  const shownPreset = useRef(alias.preset);
  useEffect(() => {
    if (shownPreset.current === alias.preset) return;
    shownPreset.current = alias.preset;
    const start = presetOf(alias.preset);
    if (start !== undefined) session.applyStart(start);
  }, [alias.preset, session]);

  // A swap, « Effacer » or a file replaces the text as one edit, so that Ctrl Z brings it back.
  useEffect(
    () =>
      session.onReplace((text) => {
        if (text.length <= UNDOABLE_LIMIT) editor.replace(text);
      }),
    [session, editor],
  );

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
      if (text.length * 3 <= ENCODING_LIMITS.maxTextBytes) return true;
      const bytes = Utf8.length(text);
      if (bytes <= ENCODING_LIMITS.maxTextBytes) return true;
      session.refusePaste(bytes);
      return false;
    },
    [session],
  );

  function openFiles(files: readonly File[]): void {
    const first = files[0];
    // Told by its size first: a file past the limit is never read (E4, E5).
    if (first === undefined || !session.acceptsFileOf(first.size)) {
      focusAfterFile.current = undefined;
      return;
    }
    void readFile(first).then((file) => {
      session.openFile(file);
    });
  }

  function onFileInput(event: ChangeEvent<HTMLInputElement>): void {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    // Only the File tab of an encoding swaps the button for a card.
    if (fileEncode) focusAfterFile.current = 'card';
    openFiles(files);
  }

  function loadExampleFile(): void {
    focusAfterFile.current = 'card';
    void fetch(EXAMPLE_FILE.path)
      .then((response) => response.arrayBuffer())
      .then((buffer) => {
        session.setFile({
          name: EXAMPLE_FILE.name,
          bytes: new Uint8Array(buffer),
          type: 'image/png',
        });
      });
  }

  // The file chosen replaces the drop zone, « Retirer » brings it back: the focus follows.
  useEffect(() => {
    const target = focusAfterFile.current;
    if (target === undefined) return;
    const element = target === 'card' ? chooseOtherInput.current : chooseInput.current;
    if (element === null) return;
    focusAfterFile.current = undefined;
    element.focus();
  }, [state.file]);

  // Base64 to image opens on the data URI of the example image (screen 6 of the mock-up).
  useEffect(() => {
    const start = presetOf(alias.preset);
    if (start?.tab !== 'file' || start.direction !== 'decode') return undefined;
    let live = true;
    fetch(EXAMPLE_FILE.path)
      .then((response) => response.arrayBuffer())
      .then((buffer) => {
        if (live) session.loadPastedExample(new Uint8Array(buffer));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [alias.preset, session]);

  const drop = useFileDrop(openFiles, false);
  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
  }, []);
  const drawerShown = narrow && drawerOpen;
  const drawerDialog = useModalDialog({ open: drawerShown, onClose: closeDrawer });

  const { tab, direction, output, fault, notice } = state;
  const codec = codecOf(state);
  const rot13 = codec === 'rot13';
  const current = isCurrent(state);
  const outdated = state.pending || state.stale || (output !== undefined && !current);
  const shown = shownOf(state);
  const fileEncode = tab === 'file' && direction === 'encode';
  const fileDecode = tab === 'file' && direction === 'decode';
  const name = codingName(codec, t);
  const inputTitle = fileEncode
    ? t.filePane
    : fileDecode
      ? t.pastedPane
      : direction === 'encode' || rot13
        ? t.textPane
        : name;
  const outputTitle = fileDecode
    ? t.filePane
    : fileEncode
      ? state.options.base64.dataUri
        ? t.dataUri
        : name
      : direction === 'encode' || rot13
        ? name
        : t.textPane;
  const range = fault === undefined ? undefined : faultRange(fault);
  const faultLine = fault === undefined ? '' : faultText(fault, codec, t, locale);
  const shownOutput = output !== undefined && (current || state.stale) ? output : undefined;
  const notes = shownOutput !== undefined && 'notes' in shownOutput ? shownOutput.notes : [];
  const marks = notes.some((note) => note.code === 'invisible');
  const inputNotice =
    notice !== undefined && (notice.code === 'too-large' || notice.code === 'not-utf8-file')
      ? notice
      : undefined;
  const outputNotice = notice !== undefined && inputNotice === undefined ? notice : undefined;
  const detectedFile = useMemo(
    () => (state.file === undefined ? undefined : FileSignature.detect(state.file.bytes)),
    [state.file],
  );

  const statusLine =
    fault !== undefined && 'position' in fault
      ? { text: t.status.error(fault.position), bad: true }
      : fault !== undefined
        ? { text: '', bad: false }
        : output !== undefined && !state.stale
          ? {
              text: statusText(output, t, locale, state.file?.name, state.options.base64.dataUri),
              bad: false,
            }
          : { text: '', bad: false };

  function swap(): void {
    session.swap();
  }

  const swapLabel = rot13 ? t.swapRot13 : direction === 'encode' ? t.swapToDecode : t.swapToEncode;

  const formatSelect = (
    <label className="enc-format">
      <span className={narrow ? 'visually-hidden' : 'enc-format-label'}>{t.format}</span>
      <span className="json-select">
        <select
          value={codec}
          title={tab === 'file' ? t.fileOnlyBase64 : undefined}
          onChange={(event) => {
            const chosen = event.target.value;
            if (isCodecId(chosen)) session.setCodec(chosen);
          }}
        >
          {tab === 'file' ? (
            <option value="base64">{t.codecs.base64}</option>
          ) : (
            GROUPS.map((group) => (
              <optgroup key={group} label={t.groups[group]}>
                {CODEC_GROUPS[group].map((id) => (
                  <option key={id} value={id}>
                    {t.codecs[id]}
                  </option>
                ))}
              </optgroup>
            ))
          )}
        </select>
        <Icon name="chevron-down" size={16} />
      </span>
    </label>
  );

  const directionChoice = rot13 ? null : (
    <Segmented
      label={t.direction}
      options={[
        { value: 'encode', label: t.encode },
        { value: 'decode', label: t.decode },
      ]}
      value={direction}
      onChange={(value) => {
        if (value !== direction) swap();
      }}
    />
  );

  const swapButton = (
    <button
      type="button"
      className="icon-button icon-button-outlined enc-swap"
      aria-label={swapLabel}
      title={t.swap}
      onClick={swap}
    >
      <Icon name="swap" size={18} />
    </button>
  );

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>): void {
    const index = TABS.indexOf(tab);
    const next =
      event.key === 'ArrowRight'
        ? TABS[(index + 1) % TABS.length]
        : event.key === 'ArrowLeft'
          ? TABS[(index - 1 + TABS.length) % TABS.length]
          : event.key === 'Home'
            ? TABS[0]
            : event.key === 'End'
              ? TABS[TABS.length - 1]
              : undefined;
    if (next === undefined) return;
    event.preventDefault();
    session.setTab(next);
    tabRefs.current.get(next)?.focus();
  }

  const tabs = (
    <div className="json-tabs enc-tabs" role="tablist" aria-label={t.tabs}>
      {TABS.map((value) => (
        <button
          key={value}
          ref={(element) => {
            if (element === null) tabRefs.current.delete(value);
            else tabRefs.current.set(value, element);
          }}
          type="button"
          role="tab"
          className="json-tab"
          aria-selected={tab === value}
          aria-controls={panelId}
          tabIndex={tab === value ? 0 : -1}
          onKeyDown={onTabKey}
          onClick={() => {
            session.setTab(value);
          }}
        >
          {t.tab[value]}
        </button>
      ))}
    </div>
  );

  const options = (
    <CodecOptions
      codec={codec}
      direction={direction}
      tab={tab}
      options={state.options}
      session={session}
      t={t}
    />
  );
  const withOptions = hasOptions(codec, direction, tab);

  const copyLabel = fileDecode ? t.copyBare : t.copy;
  const saveLabel = fileDecode ? t.saveFile : t.save;

  const inputActions = fileEncode ? (
    state.file === undefined ? null : (
      <>
        <label className="icon-button json-open" aria-label={t.chooseOther}>
          <input
            ref={chooseOtherInput}
            type="file"
            className="visually-hidden"
            onChange={onFileInput}
          />
          <Icon name="folder" size={18} />
        </label>
        <button
          type="button"
          className="icon-button"
          aria-label={t.removeFile}
          onClick={() => {
            focusAfterFile.current = 'drop';
            session.clear();
          }}
        >
          <Icon name="close" size={18} />
        </button>
      </>
    )
  ) : (
    <>
      <label className="icon-button json-open" aria-label={t.openText}>
        <input type="file" className="visually-hidden" onChange={onFileInput} />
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
        <Icon name="close" size={18} />
      </button>
    </>
  );

  const inputBody = fileEncode ? (
    state.file === undefined ? (
      <div className="enc-drop">
        <span className="enc-drop-icon" aria-hidden="true">
          <Icon name="upload" size={26} />
        </span>
        <p className="enc-drop-title">{t.dropFile}</p>
        <label className="btn btn-ink json-open">
          <input ref={chooseInput} type="file" className="visually-hidden" onChange={onFileInput} />
          {t.chooseFile}
        </label>
        <button type="button" className="enc-link" onClick={loadExampleFile}>
          {t.tryExample}
        </button>
      </div>
    ) : (
      <div className="enc-card-area">
        <FileCard
          bytes={state.file.bytes}
          detected={detectedFile}
          name={state.file.name}
          t={t}
          locale={locale}
          decoded={false}
        />
      </div>
    )
  ) : (
    <TextInput
      value={tab === 'file' ? state.pasted : state.text}
      onChange={(text) => {
        session.setText(text);
      }}
      label={inputTitle}
      control={editor}
      describedBy={fault === undefined ? undefined : faultId}
      invalid={range !== undefined}
      onPasteText={acceptPaste}
    />
  );

  const notUtf8 = shownOutput?.kind === 'not-utf8' ? shownOutput : undefined;
  const fileOutput = shownOutput?.kind === 'file' ? shownOutput : undefined;
  const outputText =
    shownOutput?.kind === 'text' ? shownOutput.text : notUtf8 !== undefined ? notUtf8.hex : '';

  const outputBody =
    fileOutput !== undefined ? (
      <div className="enc-card-area">
        <FileCard
          bytes={fileOutput.bytes}
          detected={fileOutput.detected}
          name={`decoded.${fileOutput.detected?.extension ?? 'bin'}`}
          t={t}
          locale={locale}
          decoded
        />
      </div>
    ) : (
      <TextOutput
        value={outputText}
        label={outputTitle}
        marks={marks}
        markLabel={t.invisibleMark}
      />
    );

  const stage = (
    <div className="json-stage" id={panelId} role="tabpanel">
      <div className="json-split enc-split">
        <div className="json-pane enc-input">
          <div className="json-pane-head">
            <span>{inputTitle}</span>
            {inputActions}
          </div>
          {inputNotice !== undefined && (
            <Banner
              icon
              actions={
                inputNotice.code === 'not-utf8-file' && codec === 'base64' ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    onClick={() => {
                      session.setFile(inputNotice.file);
                    }}
                  >
                    {t.openInFileTab}
                  </button>
                ) : undefined
              }
            >
              {noticeText(inputNotice, t, locale)}
            </Banner>
          )}
          {inputBody}
        </div>
        <div
          className={`json-pane enc-output${outdated ? ' is-stale' : ''}`}
          aria-busy={state.pending}
        >
          <div className="json-pane-head">
            <span>{outputTitle}</span>
            {state.stale && <small className="data-stale-tag">{t.lastValid}</small>}
            {narrow && (
              <button
                type="button"
                className="icon-button"
                aria-label={saveLabel}
                disabled={shown.save === undefined}
                onClick={shown.save}
              >
                <Icon name="download" size={18} />
              </button>
            )}
          </div>
          {fault !== undefined && (
            <Banner
              icon
              id={faultId}
              actions={
                range === undefined ? undefined : (
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    onClick={() => {
                      editor.select(range.offset, range.length);
                    }}
                  >
                    {t.seeInInput}
                  </button>
                )
              }
            >
              {faultLine}
            </Banner>
          )}
          {outputNotice !== undefined && (
            <Banner icon>{noticeText(outputNotice, t, locale)}</Banner>
          )}
          {notUtf8 !== undefined && (
            <div className="conv-info-banner enc-info" role="status">
              <Icon name="info" size={18} />
              <p>{t.notUtf8(notUtf8.byte)}</p>
              <div className="enc-info-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={() => {
                    saveFile(
                      notUtf8.bytes,
                      `decoded.${notUtf8.detected?.extension ?? 'bin'}`,
                      notUtf8.detected?.mime ?? 'application/octet-stream',
                    );
                  }}
                >
                  {t.saveAsFile}
                </button>
                {notUtf8.detected !== undefined && codec === 'base64' && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    onClick={() => {
                      session.viewAsFile();
                    }}
                  >
                    {t.viewAsFile}
                  </button>
                )}
              </div>
            </div>
          )}
          {notes.length > 0 && (
            <ul className="enc-notes" role="status">
              {notes.map((note) => (
                <li key={note.code}>{noteText(note, t)}</li>
              ))}
            </ul>
          )}
          {outputBody}
        </div>
      </div>
      <StatusLine text={statusLine.text} bad={statusLine.bad} announce={false} />
    </div>
  );

  return (
    <>
      <div className={`json-tool enc-tool${narrow ? ' has-bottom' : ''}`}>
        <ToolBand
          toolId={ENCODER_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="binary"
          tint="green"
        />
        <p className="visually-hidden" role="status">
          {status}
        </p>
        {narrow ? (
          <div className="enc-bar is-narrow">
            <div className="enc-row">
              {formatSelect}
              {swapButton}
            </div>
            <div className="enc-row">
              {tabs}
              {directionChoice}
            </div>
          </div>
        ) : (
          <>
            <div className="json-bar enc-top">
              {tabs}
              <span className="json-spacer" />
              <button
                type="button"
                className="btn btn-ghost btn-small"
                disabled={shown.copy === undefined}
                onClick={() => {
                  if (shown.copy !== undefined) copy(shown.copy());
                }}
              >
                <Icon name={status === t.copied ? 'check' : 'copy'} size={18} />
                <span className="json-bar-text">{status === t.copied ? t.copied : copyLabel}</span>
              </button>
              <button
                type="button"
                className="btn btn-accent btn-small"
                disabled={shown.save === undefined}
                onClick={shown.save}
              >
                <Icon name="download" size={18} />
                <span className="json-bar-text">{saveLabel}</span>
              </button>
            </div>
            <div className="enc-bar">
              {formatSelect}
              {directionChoice}
              {swapButton}
              {withOptions && <span className="enc-sep" aria-hidden="true" />}
              {options}
            </div>
          </>
        )}
        <div className={`json-panel${drop.dragging ? ' is-dragging' : ''}`} {...drop.handlers}>
          {stage}
          {narrow && (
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
              <div className="json-drawer-body enc-drawer-body">{options}</div>
            </dialog>
          )}
        </div>
        {narrow && (
          <div className="json-bottom">
            {withOptions && (
              <button
                type="button"
                className="btn btn-ghost btn-icon-on-phone"
                aria-expanded={drawerShown}
                aria-controls={drawerId}
                onClick={() => {
                  setDrawerOpen((open) => !open);
                }}
              >
                <Icon name="sliders" size={18} />
                <span className="btn-label">{t.options}</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-accent"
              disabled={shown.copy === undefined}
              onClick={() => {
                if (shown.copy !== undefined) copy(shown.copy());
              }}
            >
              <Icon name={status === t.copied ? 'check' : 'copy'} size={18} />
              {status === t.copied ? t.copied : copyLabel}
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
                session.loadExample();
              }}
            >
              {t.tryExample}
            </button>
          }
        />
      </div>
    </>
  );
}
