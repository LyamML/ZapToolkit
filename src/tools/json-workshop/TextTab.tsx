import { useId } from 'react';

import { dataHandoff } from '../../app/handoff/TextHandoff';
import { Link } from '../../app/router/Link';
import { Icon } from '../../ui/icons';
import { CodeEditor } from './CodeEditor';
import type { WorkshopState } from './JsonWorkshopSession';
import { Banner, Check, Segmented, SideSection, StatusLine } from './parts';
import { documentStatus } from './status';
import type { Workshop } from './workshop';

/**
 * What is wrong with the document, above its editor: the fault with "Go to the error" and
 * "Repair" (E1, E2), a failure (E4, E9), a rewrite refused (E7, E8), a key written twice
 * (A9), and what "Repair" changed.
 */
export function DocumentBanners({
  w,
  errorId,
}: {
  readonly w: Workshop;
  readonly errorId: string;
}): React.JSX.Element {
  const { doc, notice, repaired } = w.state;
  const { t, m, session, editor } = w;
  const duplicate = doc.status === 'valid' ? doc.duplicates[0] : undefined;
  return (
    <>
      {notice !== undefined && notice.code !== 'superseded' && (
        <Banner id={errorId}>{m.failure(notice)}</Banner>
      )}
      {doc.status === 'failed' && doc.failure !== undefined && notice === undefined && (
        <Banner id={errorId}>{m.failure(doc.failure)}</Banner>
      )}
      {doc.status === 'invalid' && doc.issue !== undefined && notice === undefined && (
        <Banner
          id={errorId}
          title={m.position(doc.issue)}
          actions={
            <>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => {
                  const issue = doc.issue;
                  if (issue !== undefined) {
                    editor.select(issue.offset, Math.max(issue.length, 0));
                  }
                }}
              >
                {t.error.goTo}
              </button>
              {doc.repairable && (
                <button
                  type="button"
                  className="btn btn-ink btn-small"
                  onClick={() => void session.rewrite('repair')}
                >
                  <Icon name="wrench" size={16} />
                  {t.error.repair}
                </button>
              )}
            </>
          }
        >
          {m.issue(doc.issue)}
        </Banner>
      )}
      {duplicate !== undefined && (
        <Banner
          alert={false}
          actions={
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => {
                editor.goToLine(duplicate.lines[1]);
              }}
            >
              {t.error.goToLine}
            </button>
          }
        >
          {m.duplicate(duplicate.key, duplicate.lines)}
        </Banner>
      )}
      {repaired !== undefined && repaired.length > 0 && (
        <div className="json-repaired" role="status">
          <div>
            <strong>{t.error.repaired}</strong>
            <ul>
              {repaired.map((change) => (
                <li key={change.kind}>{m.repair(change)}</li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => {
              session.undo();
            }}
          >
            {t.error.undo}
          </button>
        </div>
      )}
    </>
  );
}

/** The document's editor, its fault underlined; Ctrl+Z goes through the session (A5). */
export function DocumentEditor({
  w,
  errorId,
  errorLines,
  matchLines,
}: {
  readonly w: Workshop;
  readonly errorId: string;
  readonly errorLines?: ReadonlySet<number>;
  readonly matchLines?: ReadonlySet<number>;
}): React.JSX.Element {
  const { state, session } = w;
  const issue = state.doc.status === 'invalid' ? state.doc.issue : undefined;
  return (
    <CodeEditor
      control={w.editor}
      value={state.text}
      lineCount={state.doc.lineCount}
      onChange={(text) => {
        session.setText(text);
      }}
      label={w.t.editorLabel}
      wrap={state.settings.wrap}
      underline={issue}
      {...(errorLines === undefined ? {} : { errorLines })}
      {...(matchLines === undefined ? {} : { matchLines })}
      describedBy={hasBanner(state) ? errorId : undefined}
      invalid={issue !== undefined}
      onUndo={() => {
        session.undo();
      }}
      onRedo={() => {
        session.redo();
      }}
      onPasteText={w.acceptPaste}
    />
  );
}

function hasBanner(state: WorkshopState): boolean {
  return (
    state.notice !== undefined || state.doc.status === 'invalid' || state.doc.status === 'failed'
  );
}

/** Text tab: the editor, and the rewrites in the panel (mockup, first screen). */
export function TextTab({
  w,
  minifyFirst,
}: {
  readonly w: Workshop;
  readonly minifyFirst: boolean;
}): React.JSX.Element {
  const errorId = useId();
  const status = documentStatus(w);
  return (
    <>
      {w.layout(
        <div className="json-stage">
          <DocumentBanners w={w} errorId={errorId} />
          <DocumentEditor w={w} errorId={errorId} />
          <StatusLine text={status.text} bad={status.bad} />
        </div>,
        <TextSide w={w} minifyFirst={minifyFirst} />,
      )}
    </>
  );
}

function TextSide({
  w,
  minifyFirst,
}: {
  readonly w: Workshop;
  readonly minifyFirst: boolean;
}): React.JSX.Element {
  const { t, state, session } = w;
  const { settings } = state;
  const invalid = state.doc.status !== 'valid';
  const separatorId = useId();
  return (
    <>
      <SideSection title={t.format.title}>
        <Segmented
          legend={t.format.indent}
          options={[
            { value: 2, label: t.format.spaces2 },
            { value: 4, label: t.format.spaces4 },
            { value: 'tab', label: t.format.tab },
          ]}
          value={settings.indent}
          onChange={(indent) => {
            session.changeSettings({ indent });
          }}
        />
        <Check
          label={t.format.sortKeys}
          checked={settings.sortKeys}
          onChange={(sortKeys) => {
            session.changeSettings({ sortKeys });
          }}
        />
        <div className="json-button-row">
          <button
            type="button"
            className={`btn btn-small ${minifyFirst ? 'btn-ghost' : 'btn-ink'}`}
            disabled={invalid}
            onClick={() => void session.rewrite('format')}
          >
            {t.format.format}
          </button>
          <button
            type="button"
            className={`btn btn-small ${minifyFirst ? 'btn-ink' : 'btn-ghost'}`}
            disabled={invalid}
            onClick={() => void session.rewrite('minify')}
          >
            {t.format.minify}
          </button>
        </div>
      </SideSection>
      <SideSection title={t.transform.title}>
        <div className="json-field">
          <span className="json-field-head">{t.transform.nested}</span>
          <div className="json-pair">
            <button
              type="button"
              className="btn btn-ghost btn-small"
              disabled={invalid}
              onClick={() => void session.rewrite('flatten')}
            >
              {t.transform.flatten}
            </button>
            <span className="json-pair-arrow" aria-hidden="true">
              ⇄
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-small"
              disabled={invalid}
              onClick={() => void session.rewrite('unflatten')}
            >
              {t.transform.unflatten}
            </button>
          </div>
          <p className="json-hint json-mono">{t.transform.flatHint}</p>
        </div>
        <div className="json-field">
          <label htmlFor={separatorId}>{t.transform.separator}</label>
          <div className="json-select">
            <select
              id={separatorId}
              value={settings.separator}
              disabled={invalid}
              onChange={(event) => {
                const separator = event.target.value;
                if (separator === '.' || separator === '_' || separator === '/') {
                  session.changeSettings({ separator });
                }
              }}
            >
              {(['.', '_', '/'] as const).map((separator) => (
                <option key={separator} value={separator}>
                  {t.transform.separators[separator]}
                </option>
              ))}
            </select>
            <Icon name="chevron-down" size={16} />
          </div>
        </div>
        <div className="json-field">
          <span className="json-field-head">{t.transform.jsonText}</span>
          <div className="json-pair">
            <button
              type="button"
              className="btn btn-ghost btn-small"
              disabled={invalid}
              onClick={() => void session.rewrite('escape')}
            >
              {t.transform.escape}
            </button>
            <span className="json-pair-arrow" aria-hidden="true">
              ⇄
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-small"
              disabled={state.doc.status === 'empty' || state.doc.status === 'pending'}
              onClick={() => void session.rewrite('unescape')}
            >
              {t.transform.unescape}
            </button>
          </div>
          <p className="json-hint json-mono">{t.transform.escapeHint}</p>
        </div>
      </SideSection>
      <SideSection title={t.display.title}>
        <Check
          label={t.display.wrap}
          checked={settings.wrap}
          onChange={(wrap) => {
            session.changeSettings({ wrap });
          }}
        />
        {/* The same JSON as CSV, YAML, XML, TOML: handed over in sessionStorage (D-065). */}
        <Link
          to="/data/convert"
          className="btn btn-ghost btn-small json-other-languages"
          onNavigate={() => {
            dataHandoff.offer(state.text);
          }}
        >
          <Icon name="swap" size={16} />
          {t.display.otherFormats}
        </Link>
      </SideSection>
    </>
  );
}
