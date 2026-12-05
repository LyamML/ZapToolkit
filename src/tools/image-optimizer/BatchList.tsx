import { useLocale } from '../../app/i18n/LocaleContext';
import { Icon } from '../../ui/icons';
import { numbersFor, type ImageNumbers } from './format';
import {
  finishedCount,
  isFresh,
  readyItems,
  type ImageItem,
  type OptimizerState,
} from './ImageOptimizerSession';
import { errorMessage } from './messages';
import { FORMAT_NAMES, texts } from './texts';
import { useBlobImage } from './useObjectUrl';

interface BatchListProps {
  readonly state: OptimizerState;
  readonly compact: boolean;
  /** Opens the comparison of a line (A12). */
  readonly onOpen: (id: number) => void;
  readonly onRemove: (id: number) => void;
  /** Stops the batch (A14). */
  readonly onCancel: () => void;
  readonly onDownload: (item: ImageItem) => void;
}

/**
 * The list of a batch (spec § 2.2): the progress card while it runs, the summary after, and a
 * line per file with its thumbnail, sizes before → after and state. A refused file keeps its
 * line with the reason (E11). A click on a line opens its comparison (A12).
 */
export function BatchList({
  state,
  compact,
  onOpen,
  onRemove,
  onCancel,
  onDownload,
}: BatchListProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const numbers = numbersFor(locale);
  const ready = readyItems(state);
  const pending = state.items.some(
    (item) => item.image !== undefined && !isFresh(state, item) && item.status !== 'failed',
  );

  let head: React.ReactNode = null;
  if (state.batch === 'running') {
    const total = state.runIds.length;
    const done = finishedCount(state);
    const current = state.items.find((item) => item.status === 'running');
    head = (
      <div className="img-run">
        <div className="img-run-head">
          <strong>{t.batch.running}</strong>
          <span>{t.batch.progress(numbers.number(done), numbers.number(total))}</span>
        </div>
        <div className="img-run-bar" aria-hidden="true">
          <b style={{ width: `${String(total === 0 ? 0 : (done / total) * 100)}%` }} />
        </div>
        <div className="img-run-foot">
          <span>{current?.file.name}</span>
          <button type="button" className="btn btn-ghost btn-small" onClick={onCancel}>
            <Icon name="close" size={18} />
            {t.batch.cancel}
          </button>
        </div>
      </div>
    );
  } else if (ready.length > 0 && !pending) {
    const before = ready.reduce((total, item) => total + item.file.size, 0);
    const after = ready.reduce((total, item) => total + (item.result?.bytes.length ?? 0), 0);
    head = (
      <div className="img-summary">
        <strong>{t.batch.summary(ready.length, numbers.number(ready.length))}</strong>
        <span className="img-sum-sizes">
          {numbers.bytes(before)} → {numbers.bytes(after)}
        </span>
        <span className="img-gain">{numbers.gain(before, after)}</span>
      </div>
    );
  }

  return (
    <div className="img-batch">
      {state.leftOut > 0 && <p className="img-note">{t.leftOut(numbers.number(state.leftOut))}</p>}
      {head}
      <div className="img-list-card">
        <ul>
          {state.items.map((item) => (
            <BatchRow
              key={item.id}
              item={item}
              fresh={isFresh(state, item)}
              numbers={numbers}
              compact={compact}
              onOpen={() => {
                onOpen(item.id);
              }}
              onRemove={() => {
                onRemove(item.id);
              }}
              onDownload={() => {
                onDownload(item);
              }}
            />
          ))}
        </ul>
      </div>
    </div>
  );
}

interface BatchRowProps {
  readonly item: ImageItem;
  readonly fresh: boolean;
  readonly numbers: ImageNumbers;
  readonly compact: boolean;
  readonly onOpen: () => void;
  readonly onRemove: () => void;
  readonly onDownload: () => void;
}

function BatchRow({
  item,
  fresh,
  numbers,
  compact,
  onOpen,
  onRemove,
  onDownload,
}: BatchRowProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale].batch;
  const name = item.file.name;
  const thumbnail = useBlobImage(item.image === undefined ? undefined : item.file);
  const hasThumbnail = item.image !== undefined;
  const result = fresh ? item.result : undefined;
  const failed = item.status === 'failed' || item.status === 'refused';

  if (failed) {
    return (
      <li className="img-row is-error" data-row={item.id}>
        <span className="img-thumb checker" aria-hidden="true">
          {hasThumbnail && <img ref={thumbnail} alt="" loading="lazy" />}
        </span>
        <span className="img-row-name">
          <strong>{name}</strong>
          <span>{numbers.bytes(item.file.size)}</span>
        </span>
        <span className="img-row-state">
          <span className="img-dot-warn" aria-hidden="true">
            !
          </span>
          {item.error === undefined ? t.failed : errorMessage(locale, item.error)}
        </span>
        <span className="img-row-actions">
          <RemoveButton name={name} onRemove={onRemove} />
        </span>
      </li>
    );
  }

  const size = item.image?.size;
  let detail = size === undefined ? '' : numbers.size(size);
  if (!compact && result !== undefined && size !== undefined) {
    if (result.kept) {
      detail = `${detail} · ${t.keptBecause(FORMAT_NAMES[result.format])}`;
    } else if (result.width !== size.width || result.height !== size.height) {
      detail = `${detail} → ${numbers.size(result)}`;
    }
    if (result.animated) {
      detail = `${detail} · ${texts[locale].notes.animated}`;
    }
  }

  let sizes: React.ReactNode = numbers.bytes(item.file.size);
  if (result !== undefined) {
    sizes = result.kept ? (
      <>
        <strong>{numbers.bytes(result.bytes.length)}</strong>, {t.unchanged}
      </>
    ) : (
      <>
        {numbers.bytes(item.file.size)} → <strong>{numbers.bytes(result.bytes.length)}</strong>
      </>
    );
  }

  return (
    <li className="img-row" data-row={item.id}>
      <span className="img-thumb checker" aria-hidden="true">
        {hasThumbnail && <img ref={thumbnail} alt="" loading="lazy" />}
      </span>
      <button type="button" className="img-row-name" onClick={onOpen} aria-label={t.open(name)}>
        <strong>{name}</strong>
        {!compact && <span>{detail}</span>}
      </button>
      {compact ? (
        <>
          <RowState item={item} fresh={fresh} />
          <span className="img-row-size">{sizes}</span>
        </>
      ) : (
        <>
          <span className="img-row-size">{sizes}</span>
          <RowState item={item} fresh={fresh} />
        </>
      )}
      {!compact && (
        <span className="img-row-actions">
          {result !== undefined && (
            <button
              type="button"
              className="icon-button"
              aria-label={t.download(name)}
              onClick={onDownload}
            >
              <Icon name="download" size={18} />
            </button>
          )}
          <RemoveButton name={name} onRemove={onRemove} />
        </span>
      )}
    </li>
  );
}

function RowState({
  item,
  fresh,
}: {
  readonly item: ImageItem;
  readonly fresh: boolean;
}): React.JSX.Element {
  const t = texts[useLocale()].batch;
  if (item.status === 'running') {
    return (
      <span className="img-row-state">
        <span className="img-dot-run" aria-hidden="true" />
        {t.working}
      </span>
    );
  }
  if (item.status === 'waiting') {
    return <span className="img-row-state is-wait">{t.waiting}</span>;
  }
  if (item.status === 'cancelled') {
    return <span className="img-row-state is-wait">{t.cancelled}</span>;
  }
  if (fresh && item.result !== undefined) {
    return (
      <span className="img-row-state">
        <span className="img-dot-ok" aria-hidden="true">
          <Icon name="check" size={14} strokeWidth={2.5} />
        </span>
        {item.result.kept ? t.kept : t.done}
      </span>
    );
  }
  return <span className="img-row-state" />;
}

function RemoveButton({
  name,
  onRemove,
}: {
  readonly name: string;
  readonly onRemove: () => void;
}): React.JSX.Element {
  const t = texts[useLocale()].batch;
  return (
    <button type="button" className="icon-button" aria-label={t.remove(name)} onClick={onRemove}>
      <Icon name="trash" size={18} />
    </button>
  );
}
