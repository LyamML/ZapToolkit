import { useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';

import { JSON_LIMITS } from '../../engines/json/JsonLimits';
import { isContainer, sizeOf, type JsonNode } from '../../engines/json/JsonNode';
import { shortPath } from '../../engines/json/JsonPaths';
import { printJson } from '../../engines/json/JsonPrinter';
import { JsonTree, type TreeRow, type TreeValueRow } from '../../engines/json/JsonTree';
import { Icon } from '../../ui/icons';
import { Check, SideSection, StatusLine } from './parts';
import { documentStatus, lastValidNote } from './status';
import type { Workshop } from './workshop';

/** Height of a line of the tree, in CSS pixels: the same as the stylesheet's. */
const ROW_HEIGHT = 28;
/** On a phone, 44 px to touch (the stylesheet's mobile rule). */
const TOUCH_ROW_HEIGHT = 44;
/** Lines drawn above and below the visible ones. */
const OVERSCAN = 20;
/** Lines drawn when the browser cannot tell the height (tests). */
const FALLBACK_ROWS = 200;

/** Tree tab (spec 2.2): the tree in the work area, the chosen item in the panel. */
export function TreeTab({ w }: { readonly w: Workshop }): React.JSX.Element {
  const root = w.state.tree.result?.root;
  const status = documentStatus(w);
  return (
    <>
      {root === undefined ? (
        w.layout(
          <div className="json-stage">
            <div className="json-tree-empty" />
            <StatusLine text={status.text} bad={status.bad} />
          </div>,
        )
      ) : (
        // A new document starts a new tree: its open items and choice start over.
        <LoadedTree key={w.state.validVersion} w={w} root={root} />
      )}
    </>
  );
}

function LoadedTree({
  w,
  root,
}: {
  readonly w: Workshop;
  readonly root: JsonNode;
}): React.JSX.Element {
  const { t, state, session } = w;
  const tree = useMemo(() => new JsonTree(root), [root]);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => tree.initialExpanded());
  const [shown, setShown] = useState<ReadonlyMap<string, number>>(() => new Map());
  const [activeId, setActiveId] = useState('$');
  const sortKeys = state.settings.treeSortKeys;
  const rows = useMemo(
    () => tree.rows({ expanded, shown, sortKeys }),
    [tree, expanded, shown, sortKeys],
  );
  const activeIndex = Math.max(
    0,
    rows.findIndex((row) => row.id === activeId),
  );
  const active = rows[activeIndex];
  const selected = active?.kind === 'value' ? active : undefined;
  const status = documentStatus(w);

  function toggle(id: string, open?: boolean): void {
    setExpanded((before) => {
      const next = new Set(before);
      const willOpen = open ?? !next.has(id);
      if (willOpen) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function showMore(parentId: string, all: boolean, size: number): void {
    setShown((before) => {
      const next = new Map(before);
      const current = before.get(parentId) ?? JSON_LIMITS.treePage;
      next.set(
        parentId,
        all ? Math.min(size, JSON_LIMITS.treeShowAll) : current + JSON_LIMITS.treePage,
      );
      return next;
    });
  }

  return (
    <>
      {w.layout(
        <div className="json-stage">
          <div className="json-tree-head">
            <span />
            <button
              type="button"
              className="json-text-button"
              onClick={() => {
                setExpanded(tree.allContainers({ shown }));
              }}
            >
              <Icon name="expand" size={16} />
              {t.tree.expandAll}
            </button>
            <button
              type="button"
              className="json-text-button"
              onClick={() => {
                setExpanded(new Set());
                setActiveId('$');
              }}
            >
              <Icon name="collapse" size={16} />
              {t.tree.collapseAll}
            </button>
          </div>
          <TreeList
            w={w}
            rows={rows}
            activeIndex={activeIndex}
            onActivate={(row) => {
              setActiveId(row.id);
            }}
            onToggle={toggle}
            onMore={(row, all) => {
              const parent = rows.find((candidate) => candidate.id === row.parentId);
              showMore(row.parentId, all, parent?.kind === 'value' ? sizeOf(parent.node) : 0);
            }}
            onExpandSiblings={(row) => {
              const siblings = rows.filter(
                (candidate): candidate is TreeValueRow =>
                  candidate.kind === 'value' &&
                  candidate.depth === row.depth &&
                  isContainer(candidate.node) &&
                  candidate.location.slice(0, -1).join('\u0000') ===
                    row.location.slice(0, -1).join('\u0000'),
              );
              setExpanded(
                (before) => new Set([...before, ...siblings.map((sibling) => sibling.id)]),
              );
            }}
          />
          <StatusLine text={status.text} bad={status.bad} right={lastValidNote(w)} />
        </div>,
        <>
          <SideSection title={t.tree.selected}>
            {selected === undefined ? (
              <p className="json-hint">{t.tree.none}</p>
            ) : (
              <Selected w={w} row={selected} />
            )}
          </SideSection>
          <SideSection title={t.display.title}>
            <Check
              label={t.tree.sortKeys}
              checked={sortKeys}
              onChange={(treeSortKeys) => {
                session.changeSettings({ treeSortKeys });
              }}
            />
            <p className="json-hint">{t.tree.sortHint}</p>
          </SideSection>
        </>,
      )}
    </>
  );
}

interface TreeListProps {
  readonly w: Workshop;
  readonly rows: readonly TreeRow[];
  readonly activeIndex: number;
  readonly onActivate: (row: TreeRow) => void;
  readonly onToggle: (id: string, open?: boolean) => void;
  readonly onMore: (row: TreeRow & { kind: 'more' }, all: boolean) => void;
  readonly onExpandSiblings: (row: TreeValueRow) => void;
}

/**
 * The ARIA tree (spec § 3): one focus stop, the active line named by
 * `aria-activedescendant`; arrows, Home, End, Enter and `*`. Only the lines on screen are
 * drawn, so a large document scrolls as fast as a small one.
 */
function TreeList({
  w,
  rows,
  activeIndex,
  onActivate,
  onToggle,
  onMore,
  onExpandSiblings,
}: TreeListProps): React.JSX.Element {
  const baseId = useId();
  const list = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState({ top: 0, height: 0 });
  const rowHeight = w.narrow ? TOUCH_ROW_HEIGHT : ROW_HEIGHT;
  const visibleRows = scroll.height > 0 ? Math.ceil(scroll.height / rowHeight) : FALLBACK_ROWS;
  const first = Math.max(0, Math.floor(scroll.top / rowHeight) - OVERSCAN);
  const last = Math.min(rows.length, first + visibleRows + 2 * OVERSCAN);
  const rowDomId = (index: number) => `${baseId}-row-${String(index)}`;

  function moveTo(index: number): void {
    const row = rows[Math.max(0, Math.min(rows.length - 1, index))];
    if (row === undefined) return;
    onActivate(row);
    const element = list.current;
    if (element !== null) {
      const top = rows.indexOf(row) * rowHeight;
      if (top < element.scrollTop) element.scrollTop = top;
      else if (
        top + rowHeight > element.scrollTop + element.clientHeight &&
        element.clientHeight > 0
      )
        element.scrollTop = top + rowHeight - element.clientHeight;
    }
  }

  /** A click on a line chooses it; on its arrow, it also opens or closes it. */
  function handleClick(event: MouseEvent<HTMLDivElement>): void {
    if (!(event.target instanceof Element)) return;
    const line = event.target.closest<HTMLElement>('[data-row]');
    const row = rows[Number(line?.dataset.row)];
    if (row === undefined || row.kind !== 'value') return;
    onActivate(row);
    if (isContainer(row.node) && event.target.closest('.json-twisty') !== null) {
      onToggle(row.id);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const row = rows[activeIndex];
    if (row === undefined) return;
    const container = row.kind === 'value' && isContainer(row.node);
    switch (event.key) {
      case 'ArrowDown':
        moveTo(activeIndex + 1);
        break;
      case 'ArrowUp':
        moveTo(activeIndex - 1);
        break;
      case 'Home':
        moveTo(0);
        break;
      case 'End':
        moveTo(rows.length - 1);
        break;
      case 'ArrowRight':
        if (container && !row.expanded) onToggle(row.id, true);
        else if (container) moveTo(activeIndex + 1);
        break;
      case 'ArrowLeft':
        if (container && row.expanded) onToggle(row.id, false);
        else moveTo(parentIndex(rows, activeIndex));
        break;
      case 'Enter':
      case ' ':
        if (row.kind === 'more') onMore(row, false);
        else if (container) onToggle(row.id);
        break;
      case '*':
        if (row.kind === 'value') onExpandSiblings(row);
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  return (
    <div
      ref={list}
      className="json-tree"
      role="tree"
      aria-label={w.t.tree.label}
      tabIndex={0}
      aria-activedescendant={rows[activeIndex] === undefined ? undefined : rowDomId(activeIndex)}
      onKeyDown={handleKeyDown}
      onClick={handleClick}
      onScroll={(event) => {
        setScroll({ top: event.currentTarget.scrollTop, height: event.currentTarget.clientHeight });
      }}
    >
      {first > 0 && (
        <div
          className="json-tree-spacer"
          style={{ height: first * rowHeight }}
          aria-hidden="true"
        />
      )}
      {rows.slice(first, last).map((row, offset) => {
        const index = first + offset;
        return (
          <TreeLine
            key={index}
            w={w}
            row={row}
            index={index}
            domId={rowDomId(index)}
            active={index === activeIndex}
            onMore={onMore}
          />
        );
      })}
      {last < rows.length && (
        <div
          className="json-tree-spacer"
          style={{ height: (rows.length - last) * rowHeight }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

function parentIndex(rows: readonly TreeRow[], index: number): number {
  const depth = rows[index]?.depth ?? 0;
  for (let candidate = index - 1; candidate >= 0; candidate -= 1) {
    if ((rows[candidate]?.depth ?? 0) < depth) return candidate;
  }
  return index;
}

function TreeLine({
  w,
  row,
  index,
  domId,
  active,
  onMore,
}: {
  readonly w: Workshop;
  readonly row: TreeRow;
  readonly index: number;
  readonly domId: string;
  readonly active: boolean;
  readonly onMore: (row: TreeRow & { kind: 'more' }, all: boolean) => void;
}): React.JSX.Element {
  const indent = { paddingLeft: 4 + row.depth * 20 };
  if (row.kind === 'more') {
    return (
      <div
        id={domId}
        role="treeitem"
        aria-level={row.depth + 1}
        aria-setsize={row.setSize}
        aria-posinset={row.position}
        aria-selected={active}
        className={`json-node json-node-more${active ? ' is-selected' : ''}`}
        style={indent}
      >
        <span className="json-twisty is-leaf" />
        <button
          type="button"
          className="json-text-button"
          onClick={() => {
            onMore(row, false);
          }}
        >
          {w.t.tree.next(Math.min(JSON_LIMITS.treePage, row.hidden))}
        </button>
        {row.canShowAll && (
          <button
            type="button"
            className="json-text-button"
            onClick={() => {
              onMore(row, true);
            }}
          >
            {w.t.tree.showAll}
          </button>
        )}
      </div>
    );
  }
  const container = isContainer(row.node);
  return (
    <div
      id={domId}
      role="treeitem"
      aria-level={row.depth + 1}
      aria-setsize={row.setSize}
      aria-posinset={row.position}
      aria-selected={active}
      aria-expanded={container ? row.expanded : undefined}
      className={`json-node${active ? ' is-selected' : ''}`}
      style={indent}
      data-row={index}
    >
      <span className={`json-twisty${container ? '' : ' is-leaf'}`}>
        <Icon name={row.expanded ? 'chevron-down' : 'chevron-right'} size={14} />
      </span>
      {row.step !== undefined &&
        (typeof row.step === 'number' ? (
          <span className="json-idx">{row.step}</span>
        ) : (
          <span className="json-k">{JSON.stringify(row.step)}</span>
        ))}
      {row.step !== undefined && <span className="json-p">{'\u00a0:\u00a0'}</span>}
      <NodeValue node={row.node} expanded={row.expanded} />
      {container && <span className="json-node-meta">{sizeText(w, row.node)}</span>}
    </div>
  );
}

function sizeText(w: Workshop, node: JsonNode): string {
  const size = sizeOf(node);
  return node.kind === 'object' ? w.t.tree.keys(size) : w.t.tree.items(size);
}

function NodeValue({
  node,
  expanded,
}: {
  readonly node: JsonNode;
  readonly expanded: boolean;
}): React.JSX.Element {
  switch (node.kind) {
    case 'object':
      return <span className="json-p">{expanded ? '{' : '{ … }'}</span>;
    case 'array':
      return <span className="json-p">{expanded ? '[' : '[ … ]'}</span>;
    case 'string':
      return <span className="json-s json-node-text">{node.raw}</span>;
    case 'number':
      return <span className="json-n">{node.raw}</span>;
    case 'boolean':
      return <span className="json-l">{String(node.value)}</span>;
    case 'null':
      return <span className="json-l">null</span>;
  }
}

/** The chosen item: its path, type and value, to copy or to query (spec 2.2, point 3). */
function Selected({
  w,
  row,
}: {
  readonly w: Workshop;
  readonly row: TreeValueRow;
}): React.JSX.Element {
  const { t, m } = w;
  const path = shortPath(row.location);
  const node = row.node;
  const kind = node.kind === 'number' && /^-?\d+$/.test(node.raw) ? 'integer' : node.kind;
  const value = isContainer(node) ? sizeText(w, node) : printJson(node);
  return (
    <>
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
        <dt>{t.tree.type}</dt>
        <dd>{m.type(kind)}</dd>
        <dt>{t.tree.value}</dt>
        <dd className={isContainer(node) ? undefined : 'json-mono'}>{value}</dd>
      </dl>
      <div className="json-button-row">
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => {
            w.copy(printJson(node, { indent: 2 }));
          }}
        >
          <Icon name="copy" size={16} />
          {t.tree.copyValue}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => {
            w.session.setQuery(path);
            w.session.setTab('query');
          }}
        >
          <Icon name="search" size={16} />
          {t.tree.query}
        </button>
      </div>
      <div className="json-button-stack">
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => {
            w.showInText(node.offset, node.length);
          }}
        >
          <Icon name="type" size={18} />
          {t.tree.showInText}
        </button>
        {isArrayOfObjects(node) && (
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => {
              w.session.showTable(row.location);
            }}
          >
            <Icon name="table" size={18} />
            {t.tree.showAsTable}
          </button>
        )}
      </div>
    </>
  );
}

/** "View as a table" is offered for a non-empty array of objects only (A12). */
function isArrayOfObjects(node: JsonNode): boolean {
  return (
    node.kind === 'array' &&
    node.items.length > 0 &&
    node.items.every((item) => item.kind === 'object')
  );
}
