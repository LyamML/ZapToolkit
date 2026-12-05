import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { JSON_LIMITS } from '../../engines/json/JsonLimits';
import { JsonOutputName } from '../../engines/json/JsonOutputName';
import { Icon } from '../../ui/icons';
import { saveFile } from '../../ui/saveFile';
import { useStore } from '../../ui/store';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useFileDrop } from '../../ui/useFileDrop';
import { useNarrow } from '../../ui/useNarrow';
import { JSON_WORKSHOP_ID } from './definition';
import { exampleText } from './examples';
import type { JsonWorkshopSession } from './JsonWorkshopSession';
import { WorkshopMessages } from './messages';
import { outputOf } from './output';
import { presetFor, TABS, type TabId } from './presets';
import { readJsonFile } from './readJsonFile';
import { QueryTab, SchemaTab, TableTab, TypeScriptTab } from './SplitTabs';
import { TextTab } from './TextTab';
import { texts } from './texts';
import { TreeTab } from './TreeTab';
import { EditorControl, type Workshop } from './workshop';

/** How long "Copied" stays in the status zone (spec A6). */
const COPIED_MS = 2_000;

export interface JsonWorkshopProps {
  readonly alias: ToolAlias;
  readonly session: JsonWorkshopSession;
}

const UTF8_MAX_BYTES_PER_CHAR = 3;

/** The UTF-8 size of a text, without encoding a text that cannot be over the limit. */
function overLimit(text: string): number | undefined {
  if (text.length * UTF8_MAX_BYTES_PER_CHAR <= JSON_LIMITS.maxBytes) {
    return undefined;
  }
  const bytes = new TextEncoder().encode(text).length;
  return bytes > JSON_LIMITS.maxBytes ? bytes : undefined;
}

/** The JSON workshop: one document, six views (D-053), opened on the view of its address. */
export function JsonWorkshop({ alias, session }: JsonWorkshopProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const m = useMemo(() => new WorkshopMessages(locale), [locale]);
  const state = useStore(session);
  const narrow = useNarrow();
  const preset = presetFor(alias.preset);
  const [editor] = useState(() => new EditorControl());
  const [status, setStatus] = useState('');
  const statusTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const drawerClose = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLElement>(null);
  const tabRefs = useRef(new Map<TabId, HTMLButtonElement>());
  const baseId = useId();
  const drawerId = `${baseId}-drawer`;
  const drawerTitle = `${baseId}-drawer-title`;

  // Another address of the tool (search, link) keeps the page: follow its preset.
  const shownPreset = useRef(alias.preset);
  useEffect(() => {
    if (shownPreset.current === alias.preset) return;
    shownPreset.current = alias.preset;
    session.setTab(preset.tab);
    session.changeSettings({ schemaMode: preset.schemaMode, sortKeys: preset.sortKeys });
  }, [alias.preset, preset, session]);

  // The words of an example made from a schema follow the page's language.
  useEffect(() => {
    session.setWords(t.sampleWords);
  }, [session, t.sampleWords]);

  useEffect(
    () => () => {
      clearTimeout(statusTimer.current);
    },
    [],
  );

  const announce = useCallback((text: string) => {
    clearTimeout(statusTimer.current);
    setStatus(text);
    statusTimer.current = setTimeout(() => {
      setStatus('');
    }, COPIED_MS);
  }, []);

  const copy = useCallback(
    (text: string) => {
      void navigator.clipboard.writeText(text).then(
        () => {
          announce(t.copied);
        },
        () => undefined,
      );
    },
    [announce, t.copied],
  );

  const acceptPaste = useCallback(
    (text: string) => {
      const bytes = overLimit(text);
      if (bytes === undefined) {
        return true;
      }
      session.showNotice({ code: 'too-large', bytes, which: 'document' });
      return false;
    },
    [session],
  );

  async function openFile(file: File): Promise<void> {
    const read = await readJsonFile(file);
    if ('text' in read) {
      session.replaceText(read.text, file.name);
    } else {
      session.showNotice(read.failure);
    }
  }

  function onFileInput(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file !== undefined) void openFile(file);
  }

  const drop = useFileDrop((files) => {
    const first = files[0];
    if (first !== undefined) void openFile(first);
  }, false);

  const output = outputOf(state);

  function save(): void {
    if (output === undefined) return;
    const type = output.kind === 'typescript' ? 'text/plain' : 'application/json';
    saveFile(
      new TextEncoder().encode(output.text),
      JsonOutputName.for(state.fileName, t.fileWord, output.kind),
      `${type};charset=utf-8`,
    );
  }

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    settingsButton.current?.focus();
  }, []);

  const hasSide = state.tab !== 'table';
  // On a wide screen, or on a view without settings, there is no drawer to show.
  const drawerShown = narrow && hasSide && drawerOpen;

  useEffect(() => {
    if (drawerShown) drawerClose.current?.focus();
  }, [drawerShown]);

  // Escape pressed on any control of the drawer closes it (the keys reach the section).
  useEffect(() => {
    const element = drawer.current;
    if (element === null || !drawerShown) return undefined;
    function handleKey(event: globalThis.KeyboardEvent): void {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeDrawer();
      }
    }
    element.addEventListener('keydown', handleKey);
    return () => {
      element.removeEventListener('keydown', handleKey);
    };
  }, [drawerShown, closeDrawer]);

  function layout(stage: ReactNode, side?: ReactNode): ReactNode {
    if (narrow) {
      return (
        <>
          {stage}
          {side !== undefined && (
            <section
              ref={drawer}
              id={drawerId}
              className="json-drawer"
              aria-labelledby={drawerTitle}
              hidden={!drawerShown}
            >
              <span className="json-drawer-handle" aria-hidden="true" />
              <div className="json-drawer-head">
                <h2 id={drawerTitle}>{t.settings}</h2>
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
          )}
        </>
      );
    }
    return (
      <div className={`json-work${side === undefined ? ' is-full' : ''}`}>
        {stage}
        {side !== undefined && (
          <aside className="json-side" aria-label={t.panel}>
            {side}
          </aside>
        )}
      </div>
    );
  }

  const workshop: Workshop = {
    session,
    state,
    t,
    m,
    locale,
    narrow,
    copy,
    editor,
    acceptPaste,
    layout,
  };

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>): void {
    const index = TABS.indexOf(state.tab);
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
    if (next !== undefined) {
      event.preventDefault();
      session.setTab(next);
      tabRefs.current.get(next)?.focus();
    }
  }

  const tabId = (tab: TabId) => `${baseId}-tab-${tab}`;
  const panelId = `${baseId}-panel`;

  let view: React.JSX.Element;
  switch (state.tab) {
    case 'text':
      view = <TextTab w={workshop} minifyFirst={preset.minifyFirst} />;
      break;
    case 'tree':
      view = <TreeTab w={workshop} />;
      break;
    case 'table':
      view = <TableTab w={workshop} />;
      break;
    case 'query':
      view = <QueryTab w={workshop} />;
      break;
    case 'typescript':
      view = <TypeScriptTab w={workshop} />;
      break;
    case 'schema':
      view = <SchemaTab w={workshop} />;
      break;
  }

  return (
    <>
      <div className={`json-tool${narrow && hasSide ? ' has-bottom' : ''}`}>
        <ToolBand
          toolId={JSON_WORKSHOP_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="braces"
          tint="green"
        />
        <p className="visually-hidden" role="status">
          {status}
        </p>
        <div className="json-bar">
          {narrow ? (
            <label className="json-select json-view-select">
              <span className="visually-hidden">{t.tabsLabel}</span>
              <select
                value={state.tab}
                onChange={(event) => {
                  const tab = TABS.find((name) => name === event.target.value);
                  if (tab !== undefined) session.setTab(tab);
                }}
              >
                {TABS.map((tab) => (
                  <option key={tab} value={tab}>
                    {tab === state.tab ? t.viewOption(t.tabs[tab]) : t.tabs[tab]}
                  </option>
                ))}
              </select>
              <Icon name="chevron-down" size={16} />
            </label>
          ) : (
            <div className="json-tabs" role="tablist" aria-label={t.tabsLabel}>
              {TABS.map((tab) => (
                <button
                  key={tab}
                  ref={(element) => {
                    if (element === null) tabRefs.current.delete(tab);
                    else tabRefs.current.set(tab, element);
                  }}
                  id={tabId(tab)}
                  type="button"
                  role="tab"
                  className="json-tab"
                  aria-selected={tab === state.tab}
                  aria-controls={panelId}
                  tabIndex={tab === state.tab ? 0 : -1}
                  onKeyDown={onTabKey}
                  onClick={() => {
                    session.setTab(tab);
                  }}
                >
                  {t.tabs[tab]}
                </button>
              ))}
            </div>
          )}
          <span className="json-spacer" />
          <label
            className={
              narrow
                ? 'icon-button icon-button-outlined json-open'
                : 'btn btn-ghost btn-small json-open'
            }
            aria-label={narrow ? t.openFile : undefined}
          >
            <input
              type="file"
              accept=".json,application/json"
              className="visually-hidden"
              onChange={onFileInput}
            />
            <Icon name="folder" size={18} />
            {!narrow && t.open}
          </label>
          <button
            type="button"
            className={narrow ? 'icon-button icon-button-outlined' : 'btn btn-ghost btn-small'}
            aria-label={narrow ? t.copy : undefined}
            disabled={output === undefined}
            onClick={() => {
              if (output !== undefined) copy(output.text);
            }}
          >
            <Icon name="copy" size={18} />
            {!narrow && t.copy}
          </button>
          {!narrow && (
            <button
              type="button"
              className="btn btn-accent btn-small"
              disabled={output === undefined}
              onClick={save}
            >
              <Icon name="download" size={18} />
              {t.save}
            </button>
          )}
        </div>
        <div
          className={`json-panel${drop.dragging ? ' is-dragging' : ''}`}
          id={panelId}
          {...(narrow
            ? { role: 'region', 'aria-label': t.tabs[state.tab] }
            : { role: 'tabpanel', 'aria-labelledby': tabId(state.tab) })}
          {...drop.handlers}
        >
          {view}
        </div>
        {narrow && (
          <div className="json-bottom">
            {hasSide && (
              <button
                ref={settingsButton}
                type="button"
                className="btn btn-ghost"
                aria-expanded={drawerShown}
                aria-controls={drawerId}
                onClick={() => {
                  setDrawerOpen((open) => !open);
                }}
              >
                <Icon name="sliders" size={18} />
                {t.settings}
              </button>
            )}
            <button
              type="button"
              className="btn btn-accent"
              disabled={output === undefined}
              onClick={save}
            >
              <Icon name="download" size={18} />
              {t.save}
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
                session.replaceText(exampleText(preset.example, locale));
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
