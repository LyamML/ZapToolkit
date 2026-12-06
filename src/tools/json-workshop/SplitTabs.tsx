import { useId, useMemo, type ChangeEvent } from 'react';

import { converterHandoff } from '../../app/handoff/TextHandoff';
import { Link } from '../../app/router/Link';
import { shortPath } from '../../engines/json/JsonPaths';
import { LineIndex } from '../../engines/json/LineIndex';
import { Icon } from '../../ui/icons';
import { CodeEditor } from './CodeEditor';
import type { PageFailure } from './messages';
import { Banner, Check, Pane, PaneCopy, Segmented, SideSection, StatusLine } from './parts';
import { readJsonFile } from './readJsonFile';
import { documentStatus, lastValidNote } from './status';
import { DocumentBanners, DocumentEditor } from './TextTab';
import type { Workshop } from './workshop';

/** A result of the query shown up to 1 MB; past it, only copied or saved (spec § 3). */
export const RESULT_DISPLAY_LIMIT = 1024 * 1024;

/**
 * Table tab (spec A12): the first array of objects, or the one chosen in the tree, read only.
 * The table is computed in the worker; the side panel says which array is shown.
 */
export function TableTab({ w }: { readonly w: Workshop }): React.JSX.Element {
  const { t, m, state, session } = w;
  const result = state.table.result;
  const table = result?.table;
  const path = table === undefined ? undefined : shortPath(table.location);
  const status = documentStatus(w);
  return (
    <>
      {w.layout(
        <div className="json-stage">
          <FailureBanner w={w} failure={state.table.failure} />
          {table === undefined || path === undefined ? (
            <p className="json-table-empty">{result === undefined ? '' : t.table.empty}</p>
          ) : (
            <>
              <div className="json-tree-head json-table-head">
                <span className="json-table-label">{t.table.title}</span>
                <code className="json-table-path">{path}</code>
                {!result?.first && (
                  <button
                    type="button"
                    className="json-text-button"
                    onClick={() => {
                      session.showTable(undefined);
                    }}
                  >
                    <Icon name="chevron-left" size={16} />
                    {t.table.backToFirst}
                  </button>
                )}
              </div>
              <div className="json-table-wrap">
                <table className="json-table">
                  <caption className="visually-hidden">{t.table.label(path)}</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="json-table-index">
                        #
                      </th>
                      {table.columns.map((column) => (
                        <th key={column} scope="col">
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row, index) => (
                      <tr key={index}>
                        <td className="json-table-index">{index}</td>
                        {row.map((cell, column) => (
                          <td key={column}>{cell ?? ''}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <StatusLine
            text={status.text}
            bad={status.bad}
            right={
              lastValidNote(w) ??
              (table === undefined
                ? undefined
                : table.rows.length < table.total
                  ? m.status.tableRows(m.count(table.rows.length), m.count(table.total))
                  : m.status.rows(m.count(table.total), table.total))
            }
          />
        </div>,
        table === undefined || path === undefined ? undefined : (
          <SideSection title={t.table.shown}>
            <div className="json-field">
              <span className="json-field-head">{t.tree.path}</span>
              <div className="json-path-box">
                <code>{path}</code>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={t.tree.copyPath}
                  onClick={() => {
                    w.copy(path);
                  }}
                >
                  <Icon name="copy" size={18} />
                </button>
              </div>
            </div>
            <dl className="json-kv">
              <dt>{t.table.rows}</dt>
              <dd>{m.count(table.total)}</dd>
              <dt>{t.table.columns}</dt>
              <dd>{m.count(table.columns.length)}</dd>
            </dl>
            <div className="json-button-stack">
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => {
                  w.showInText(table.range.offset, table.range.length);
                }}
              >
                <Icon name="type" size={18} />
                {t.tree.showInText}
              </button>
            </div>
          </SideSection>
        ),
      )}
    </>
  );
}

/** A failure of a derived tab, as a banner; nothing for a request replaced by a newer one. */
function FailureBanner({
  w,
  failure,
}: {
  readonly w: Workshop;
  readonly failure: PageFailure | undefined;
}) {
  if (failure === undefined || failure.code === 'superseded') {
    return null;
  }
  if (failure.code === 'query-syntax') {
    return <Banner>{w.m.queryColumn(failure.column)}</Banner>;
  }
  if (failure.code === 'invalid-json') {
    const prefix = failure.which === 'schema' ? `${w.m.schemaPrefix} ` : '';
    return (
      <Banner title={`${prefix}${w.m.position(failure.issue)}`}>{w.m.issue(failure.issue)}</Banner>
    );
  }
  return <Banner>{w.m.failure(failure)}</Banner>;
}

/** Query tab (spec 2.3): the query on top, the JSON and its result side by side. */
export function QueryTab({ w }: { readonly w: Workshop }): React.JSX.Element {
  const { t, m, state, session } = w;
  const errorId = useId();
  const inputId = useId();
  const { query, valid } = state;
  const result = query.result;
  const matchLines = useMemo(() => {
    if (result === undefined || valid === undefined || valid.text !== state.text) {
      return undefined;
    }
    const lines = new LineIndex(valid.text);
    return new Set(result.ranges.map((range) => lines.at(range.offset).line));
  }, [result, valid, state.text]);
  const tooLarge = result !== undefined && result.text.length > RESULT_DISPLAY_LIMIT;
  return (
    <>
      {w.layout(
        <div className="json-stage">
          <div className="json-query">
            <label htmlFor={inputId}>{t.query.label}</label>
            <input
              id={inputId}
              className="json-query-input"
              value={query.expression}
              aria-label={t.query.inputLabel}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              onChange={(event) => {
                session.setQuery(event.target.value);
              }}
            />
          </div>
          <DocumentBanners w={w} errorId={errorId} />
          <FailureBanner w={w} failure={query.failure} />
          <div className="json-split">
            <Pane title={t.query.json}>
              <DocumentEditor
                w={w}
                errorId={errorId}
                {...(matchLines === undefined ? {} : { matchLines })}
              />
            </Pane>
            <Pane
              title={t.query.result}
              action={
                <PaneCopy
                  label={t.query.copyResult}
                  disabled={result === undefined}
                  onClick={() => {
                    if (result !== undefined) w.copy(result.text);
                  }}
                />
              }
            >
              {tooLarge ? (
                <p className="json-pane-note">{m.resultTooLarge}</p>
              ) : (
                <CodeEditor
                  value={query.failure === undefined ? (result?.text ?? '') : ''}
                  label={t.query.resultLabel}
                  wrap={state.settings.wrap}
                />
              )}
            </Pane>
          </div>
          <StatusLine
            text={
              result === undefined || query.failure !== undefined
                ? ''
                : m.status.results(result.count)
            }
            right={lastValidNote(w)}
          />
        </div>,
        <>
          <SideSection title={t.query.output}>
            <Segmented
              label={t.query.output}
              options={[
                { value: 'values', label: t.query.values },
                { value: 'paths', label: t.query.paths },
              ]}
              value={state.settings.queryOutput}
              onChange={(queryOutput) => {
                session.changeSettings({ queryOutput });
              }}
            />
          </SideSection>
          <SideSection title={t.query.syntax}>
            <table className="json-cheat">
              <tbody>
                {t.query.cheat.map((row) => (
                  <tr key={row.code}>
                    <td>{row.code}</td>
                    <td>{row.meaning}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="json-hint">
              {t.query.examples}{' '}
              {['$.tools[*].id', '$..name', '$.tools[-1]'].map((example, index) => (
                <span key={example}>
                  {index > 0 && ', '}
                  <button
                    type="button"
                    onClick={() => {
                      session.setQuery(example);
                    }}
                  >
                    {example}
                  </button>
                </span>
              ))}
            </p>
          </SideSection>
        </>,
      )}
    </>
  );
}

/** TypeScript tab (spec 2.4): the JSON and its interfaces side by side. */
export function TypeScriptTab({ w }: { readonly w: Workshop }): React.JSX.Element {
  const { t, m, state, session } = w;
  const errorId = useId();
  const rootId = useId();
  const { result, failure } = state.typescript;
  const { settings } = state;
  return (
    <>
      {w.layout(
        <div className="json-stage">
          <DocumentBanners w={w} errorId={errorId} />
          <FailureBanner w={w} failure={failure} />
          <div className="json-split">
            <Pane title={t.query.json}>
              <DocumentEditor w={w} errorId={errorId} />
            </Pane>
            <Pane
              title={t.typescript.pane}
              action={
                <PaneCopy
                  label={t.typescript.copy}
                  disabled={result === undefined}
                  onClick={() => {
                    if (result !== undefined) w.copy(result.code);
                  }}
                />
              }
            >
              <CodeEditor
                value={result?.code ?? ''}
                label={t.typescript.outputLabel}
                wrap={settings.wrap}
              />
            </Pane>
          </div>
          <StatusLine
            text={result === undefined ? '' : m.status.types(result.count)}
            right={lastValidNote(w)}
          />
        </div>,
        <SideSection title={t.typescript.title}>
          <div className="json-field">
            <label htmlFor={rootId}>{t.typescript.rootName}</label>
            <input
              id={rootId}
              className="json-input"
              value={settings.rootName}
              spellCheck={false}
              onChange={(event) => {
                session.changeSettings({ rootName: event.target.value });
              }}
            />
          </div>
          <Segmented
            legend={t.typescript.declaration}
            options={[
              { value: 'interface', label: 'interface' },
              { value: 'type', label: 'type' },
            ]}
            value={settings.typescript.declaration}
            onChange={(declaration) => {
              session.changeSettings({ typescript: { ...settings.typescript, declaration } });
            }}
          />
          <Check
            label={t.typescript.readonly}
            checked={settings.typescript.readonly}
            onChange={(readonly) => {
              session.changeSettings({ typescript: { ...settings.typescript, readonly } });
            }}
          />
          <Check
            label={t.typescript.exported}
            checked={settings.typescript.exported}
            onChange={(exported) => {
              session.changeSettings({ typescript: { ...settings.typescript, exported } });
            }}
          />
          <p className="json-hint">
            {t.typescript.hint} (<code>aliases?</code>).
          </p>
          {/* The same JSON in Java, Kotlin, C#…: handed over in sessionStorage (D-055 § 1). */}
          <Link
            to="/developer/convert"
            className="btn btn-ghost btn-small json-other-languages"
            onNavigate={() => {
              converterHandoff.offer(state.text);
            }}
          >
            <Icon name="convert" size={16} />
            {t.typescript.otherLanguages}
          </Link>
        </SideSection>,
      )}
    </>
  );
}

/** Schema tab (spec 2.5): create a schema, check the document, or make an example. */
export function SchemaTab({ w }: { readonly w: Workshop }): React.JSX.Element {
  const { t, m, state, session } = w;
  const errorId = useId();
  const { settings } = state;
  const mode = settings.schemaMode;
  const report = state.validation.result?.report;
  const errorLines = useMemo(
    () =>
      report === undefined || state.valid?.text !== state.text
        ? undefined
        : new Set(report.issues.flatMap((issue) => (issue.line === undefined ? [] : [issue.line]))),
    [report, state.valid, state.text],
  );

  async function openSchema(file: File | undefined): Promise<void> {
    if (file === undefined) return;
    const read = await readJsonFile(file, 'schema');
    if ('text' in read) {
      session.setSchemaText(read.text);
    } else {
      session.showNotice(read.failure);
    }
  }

  const schemaEditorPane = (
    <Pane
      title={t.schema.pane}
      onFiles={(files) => void openSchema(files[0])}
      action={
        <label className="icon-button" aria-label={t.schema.openSchema}>
          <input
            type="file"
            accept=".json,application/json,application/schema+json"
            className="visually-hidden"
            onChange={(event: ChangeEvent<HTMLInputElement>) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              void openSchema(file);
            }}
          />
          <Icon name="folder" size={18} />
        </label>
      }
    >
      <CodeEditor
        value={state.schemaText}
        onChange={(text) => {
          session.setSchemaText(text);
        }}
        label={t.schema.schemaLabel}
        wrap={settings.wrap}
        onPasteText={w.acceptPaste}
      />
    </Pane>
  );

  let panes: React.JSX.Element;
  let failure: PageFailure | undefined;
  let status: { text: string; bad?: boolean; right?: string | undefined };
  if (mode === 'create') {
    const result = state.schemaOut.result;
    failure = state.schemaOut.failure;
    panes = (
      <>
        <Pane title={t.query.json}>
          <DocumentEditor w={w} errorId={errorId} />
        </Pane>
        <Pane
          title={t.schema.pane}
          action={
            <PaneCopy
              label={t.schema.copySchema}
              disabled={result === undefined}
              onClick={() => {
                if (result !== undefined) w.copy(result.code);
              }}
            />
          }
        >
          <CodeEditor
            value={result?.code ?? ''}
            label={t.schema.outputLabel}
            wrap={settings.wrap}
          />
        </Pane>
      </>
    );
    status = {
      text: result === undefined ? '' : m.status.schemaDraft('2020-12'),
      right: lastValidNote(w),
    };
  } else if (mode === 'validate') {
    failure = state.validation.failure;
    panes = (
      <>
        <Pane
          title={t.query.json}
          note={report === undefined || report.valid ? undefined : m.errors(report.total)}
        >
          <DocumentEditor
            w={w}
            errorId={errorId}
            {...(errorLines === undefined ? {} : { errorLines })}
          />
        </Pane>
        {schemaEditorPane}
      </>
    );
    status =
      report === undefined || failure !== undefined
        ? { text: '' }
        : {
            text: report.valid ? m.status.respects : m.status.breaks,
            bad: !report.valid,
            right:
              lastValidNote(w) ??
              (report.draftFromSchema
                ? m.status.draftRead(report.draft)
                : m.status.draftDefault(report.draft)),
          };
  } else {
    const sample = state.sample.result;
    failure = state.sample.failure;
    panes = (
      <>
        {schemaEditorPane}
        <Pane
          title={t.schema.examplePane}
          action={
            <PaneCopy
              label={t.schema.copyExample}
              disabled={sample === undefined}
              onClick={() => {
                if (sample !== undefined) w.copy(sample.text);
              }}
            />
          }
        >
          <CodeEditor
            value={failure === undefined ? (sample?.text ?? '') : ''}
            label={t.schema.exampleLabel}
            wrap={settings.wrap}
          />
        </Pane>
      </>
    );
    status =
      sample === undefined || failure !== undefined
        ? { text: '' }
        : {
            text: sample.report.valid ? m.status.exampleValid : m.status.exampleInvalid,
            bad: !sample.report.valid,
            right: sample.truncated ? t.schema.truncated : undefined,
          };
  }

  const issues =
    mode === 'validate'
      ? report
      : mode === 'example' && failure === undefined
        ? state.sample.result?.report
        : undefined;

  return (
    <>
      {w.layout(
        <div className="json-stage">
          {mode !== 'example' && <DocumentBanners w={w} errorId={errorId} />}
          {mode === 'example' && state.notice !== undefined && (
            <Banner>{m.failure(state.notice)}</Banner>
          )}
          <FailureBanner w={w} failure={failure} />
          <div className="json-split">{panes}</div>
          <StatusLine text={status.text} bad={status.bad ?? false} right={status.right} />
        </div>,
        <>
          <SideSection title={t.schema.title}>
            <Segmented
              stacked
              label={t.schema.title}
              options={[
                { value: 'create', label: t.schema.create },
                { value: 'validate', label: t.schema.validate },
                { value: 'example', label: t.schema.example },
              ]}
              value={mode}
              onChange={(schemaMode) => {
                session.changeSettings({ schemaMode });
              }}
            />
          </SideSection>
          {issues !== undefined && !issues.valid && (
            <SideSection title={m.errors(issues.total)} titleClass="json-result-head">
              <ol className="json-schema-results">
                {issues.issues.map((issue, index) => (
                  <li key={index} className="json-schema-error">
                    <code>{issue.path}</code>
                    <span>{m.schemaIssue(issue)}</span>
                    {issue.line !== undefined && mode === 'validate' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (issue.line !== undefined) w.editor.goToLine(issue.line);
                        }}
                      >
                        {t.schema.line(issue.line)}
                      </button>
                    )}
                  </li>
                ))}
              </ol>
              {issues.total > issues.issues.length && (
                <p className="json-hint">{m.more(issues.total - issues.issues.length)}</p>
              )}
            </SideSection>
          )}
          {mode === 'example' && (
            <SideSection title={t.schema.exampleTitle}>
              <Segmented
                legend={t.schema.properties}
                options={[
                  { value: 'required', label: t.schema.required },
                  { value: 'all', label: t.schema.all },
                ]}
                value={settings.sampleProperties}
                onChange={(sampleProperties) => {
                  session.changeSettings({ sampleProperties });
                }}
              />
              <ItemsField w={w} />
              <button
                type="button"
                className="btn btn-ghost btn-small"
                disabled={state.sample.result === undefined}
                onClick={() => {
                  const text = state.sample.result?.text;
                  if (text !== undefined) {
                    session.replaceText(text);
                    session.setTab('text');
                  }
                }}
              >
                <Icon name="braces" size={16} />
                {t.schema.openInText}
              </button>
            </SideSection>
          )}
        </>,
      )}
    </>
  );
}

/** Items per array of the example: 0 to 20. */
function ItemsField({ w }: { readonly w: Workshop }): React.JSX.Element {
  const id = useId();
  return (
    <div className="json-field">
      <label htmlFor={id}>{w.t.schema.arrayItems}</label>
      <input
        id={id}
        className="json-input"
        type="number"
        min={0}
        max={20}
        inputMode="numeric"
        value={w.state.settings.sampleItems}
        onChange={(event) => {
          const value = Math.round(Number(event.target.value));
          if (Number.isFinite(value) && value >= 0 && value <= 20) {
            w.session.changeSettings({ sampleItems: value });
          }
        }}
      />
    </div>
  );
}
