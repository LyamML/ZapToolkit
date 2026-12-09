import type { RefObject } from 'react';

import type { TextHit } from '../../engines/pdf/redact/TextSearch';
import { MAX_HITS } from '../../engines/pdf/redact/TextSearch';
import { REDACT_LIMITS } from '../../engines/pdf/redact/RedactionPlan';
import { Icon } from '../../ui/icons';
import type { RedactMessages } from './messages';
import { zoneCounts, type RedactDraft } from './redactState';
import type { ResultLines } from './redactText';

/** The search of the panel: what was typed, and what it found. */
export interface SearchView {
  readonly query: string;
  readonly matchCase: boolean;
  readonly state: 'idle' | 'searching' | 'done' | 'failed';
  readonly hits: readonly TextHit[];
  readonly ticked: ReadonlySet<string>;
}

interface SearchSectionProps {
  readonly t: RedactMessages;
  readonly search: SearchView;
  readonly input: RefObject<HTMLInputElement | null>;
  /** No page has a text layer (A3). */
  readonly noText: boolean;
  readonly onQuery: (query: string) => void;
  readonly onMatchCase: (matchCase: boolean) => void;
  readonly onTick: (id: string, ticked: boolean) => void;
  readonly onHitFocus: (hit: TextHit) => void;
  readonly onHide: () => void;
}

function pagesOf(hits: readonly TextHit[]): number {
  return new Set(hits.map((hit) => hit.page)).size;
}

/** "Find a text" (mock-up screen 1): the field, the occurrences to tick, and "Hide the 3". */
function SearchSection({
  t,
  search,
  input,
  noText,
  onQuery,
  onMatchCase,
  onTick,
  onHitFocus,
  onHide,
}: SearchSectionProps): React.JSX.Element {
  const { hits } = search;
  const ticked = hits.filter((hit) => search.ticked.has(hit.id)).length;
  const typed = search.query.trim() !== '';
  // A list for an older text or case cannot be acted on: its answer is on the way.
  const settled = search.state !== 'searching';
  const summary =
    search.state === 'searching'
      ? t.searching
      : search.state === 'failed'
        ? t.searchFailed
        : !typed || search.state === 'idle'
          ? ''
          : hits.length === 0
            ? noText
              ? t.noText
              : t.noResult
            : hits.length === 1
              ? t.foundOne
              : t.found(hits.length, pagesOf(hits));
  return (
    <div className="ed-sec">
      <div className="fld">
        <label htmlFor="rd-query">{t.searchLabel}</label>
        <input
          id="rd-query"
          ref={input}
          className="inp"
          value={search.query}
          maxLength={REDACT_LIMITS.queryLength}
          onChange={(event) => {
            onQuery(event.target.value);
          }}
        />
      </div>
      <label className="chk">
        <input
          type="checkbox"
          checked={search.matchCase}
          onChange={(event) => {
            onMatchCase(event.target.checked);
          }}
        />
        {t.matchCase}
      </label>
      <div className="rd-found-line">
        <p className="rd-found" role="status" aria-live="polite">
          {summary}
        </p>
        {hits.length > 0 && (
          <button
            type="button"
            className="btn btn-ink btn-small"
            disabled={ticked === 0 || !settled}
            onClick={onHide}
          >
            {t.hide(ticked)}
          </button>
        )}
      </div>
      {hits.length > 0 && (
        <>
          <ul className="hits" aria-busy={!settled}>
            {hits.map((hit) => (
              <li key={hit.id}>
                <label className="chk">
                  <input
                    type="checkbox"
                    disabled={!settled}
                    checked={search.ticked.has(hit.id)}
                    onChange={(event) => {
                      onTick(hit.id, event.target.checked);
                    }}
                    onFocus={() => {
                      onHitFocus(hit);
                    }}
                  />
                  {/* A text from the PDF: always shown as text, never as HTML (STRIDE). */}
                  <span>
                    {t.hitOpen(hit.page + 1)}
                    {hit.before}
                    <b>{hit.match}</b>
                    {hit.after}
                    {t.hitClose}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {hits.length >= MAX_HITS && <p className="ed-text ed-muted">{t.tooManyHits(MAX_HITS)}</p>}
        </>
      )}
    </div>
  );
}

interface MarksSectionProps {
  readonly t: RedactMessages;
  readonly draft: RedactDraft;
  readonly page: number;
  readonly tooMany: boolean;
  readonly selected: { readonly label: string } | undefined;
  readonly onGoToPage: (page: number) => void;
  readonly onHidePage: () => void;
  readonly onRemoveSelected: () => void;
}

/** "To hide": the pages with zones, the whole-page button, and what else leaves the file. */
function MarksSection({
  t,
  draft,
  page,
  tooMany,
  selected,
  onGoToPage,
  onHidePage,
  onRemoveSelected,
}: MarksSectionProps): React.JSX.Element {
  const counts = zoneCounts(draft);
  return (
    <>
      {selected !== undefined && (
        <div className="ed-sec">
          <h3>{t.selectedZone}</h3>
          <p className="ed-text">{selected.label}</p>
          <p className="ed-text ed-muted">{t.zoneKeys}</p>
          <button type="button" className="btn btn-ghost btn-small" onClick={onRemoveSelected}>
            <Icon name="trash" size={16} />
            {t.removeZone}
          </button>
        </div>
      )}
      <div className="ed-sec">
        <h3>{t.toHide}</h3>
        {counts.length === 0 ? (
          <p className="ed-text ed-muted">{t.nothingMarked}</p>
        ) : (
          <ul className="hits">
            {counts.map(([marked, count]) => (
              <li key={marked} className="mk">
                <button
                  type="button"
                  className="rd-mark-link"
                  aria-label={t.goToPage(marked + 1)}
                  aria-current={marked === page}
                  onClick={() => {
                    onGoToPage(marked);
                  }}
                >
                  <Icon name="redact" size={16} />
                  <span>{t.pageZones(marked + 1, count)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" className="btn btn-ghost btn-small" onClick={onHidePage}>
          {t.hidePage}
        </button>
        {tooMany && <p className="ed-error">{t.tooManyPages(REDACT_LIMITS.touchedPages)}</p>}
        <p className="info-line">
          <Icon name="info" size={16} />
          <span>{t.removedAlso}</span>
        </p>
      </div>
    </>
  );
}

interface EditPanelProps extends SearchSectionProps, MarksSectionProps {
  readonly searchOpen: boolean;
  readonly onClose: () => void;
}

/** The panel while marking (mock-up screen 1): "Find a text" when that tool is chosen. */
export function EditPanel(props: EditPanelProps): React.JSX.Element {
  const { t } = props;
  return (
    <>
      <div className="ed-panel-head">
        <h2 id="rd-panel-title">{props.searchOpen ? t.panelSearch : t.panelMarks}</h2>
        <div className="acts">
          <button
            type="button"
            className="icon-button ed-panel-close"
            aria-label={t.close}
            onClick={props.onClose}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
      </div>
      {props.searchOpen && <SearchSection {...props} />}
      <MarksSection {...props} />
    </>
  );
}

interface ResultPanelProps {
  readonly t: RedactMessages;
  readonly lines: ResultLines;
  readonly name: string;
  readonly info: string;
  readonly onMore: () => void;
  readonly onSave: () => void;
  readonly onClose: () => void;
}

/** The check of the new file (mock-up screen 3): what was found and done, and the file. */
export function ResultPanel({
  t,
  lines,
  name,
  info,
  onMore,
  onSave,
  onClose,
}: ResultPanelProps): React.JSX.Element {
  return (
    <>
      <div className="ed-panel-head">
        <h2 id="rd-panel-title">{t.resultTitle}</h2>
        <div className="acts">
          <button
            type="button"
            className="icon-button ed-panel-close"
            aria-label={t.close}
            onClick={onClose}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
      </div>
      <div className="ed-sec">
        <p className="verdict">
          <Icon name="shield" size={22} />
          <span>{t.verdict}</span>
        </p>
        {lines.checks.map((line, index) => (
          <p key={index} className="ok-line">
            <Icon name="check" size={16} />
            <span>{line}</span>
          </p>
        ))}
        {lines.notes.map((line, index) => (
          <p key={index} className="info-line">
            <Icon name="info" size={16} />
            <span>{line}</span>
          </p>
        ))}
        {lines.warnings.map((line, index) => (
          <p key={index} className="info-line rd-warning">
            <Icon name="alert" size={16} />
            <span>{line}</span>
          </p>
        ))}
      </div>
      <div className="ed-sec">
        <h3>{t.fileHeading}</h3>
        <p className="ed-text">
          {name}
          <br />
          <span className="ed-muted">{info}</span>
        </p>
        <button type="button" className="btn btn-accent btn-small ed-phone" onClick={onSave}>
          <Icon name="download" size={18} />
          {t.save}
        </button>
        <button type="button" className="btn btn-ghost btn-small" onClick={onMore}>
          {t.redactMore}
        </button>
      </div>
    </>
  );
}
