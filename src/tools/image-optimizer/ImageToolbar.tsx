import { useLocale } from '../../app/i18n/LocaleContext';
import { Icon } from '../../ui/icons';
import { numbersFor } from './format';
import type { ImageItem } from './ImageOptimizerSession';
import { texts } from './texts';

/** One image: back to the list, the file with its cross, "Add images" (mockup, toolbar). */
export function SingleToolbar({
  item,
  canGoBack,
  narrow,
  onBack,
  onRemove,
  onAdd,
}: {
  readonly item: ImageItem;
  /** The image was opened from a list (A12). */
  readonly canGoBack: boolean;
  readonly narrow: boolean;
  readonly onBack: () => void;
  readonly onRemove: () => void;
  readonly onAdd: () => void;
}): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale].toolbar;
  const numbers = numbersFor(locale);
  return (
    <>
      {canGoBack && (
        <button type="button" className="btn btn-ghost btn-small img-back" onClick={onBack}>
          <Icon name="arrow-right" size={18} />
          {t.back}
        </button>
      )}
      <span className="img-file-chip">
        <Icon name="image" size={18} />
        <span className="img-file-name">{item.file.name}</span>
        {item.image !== undefined && (
          <span className="img-file-size">{numbers.size(item.image.size)}</span>
        )}
        <button
          type="button"
          className="icon-button"
          aria-label={t.remove(item.file.name)}
          onClick={onRemove}
        >
          <Icon name="close" size={18} />
        </button>
      </span>
      {!narrow && (
        <button type="button" className="btn btn-ghost btn-small" data-focus="add" onClick={onAdd}>
          <Icon name="plus" size={18} />
          {t.addImages}
        </button>
      )}
    </>
  );
}

/** The list: "Add", greyed out while the batch runs. */
export function BatchToolbar({
  running,
  onAdd,
}: {
  readonly running: boolean;
  readonly onAdd: () => void;
}): React.JSX.Element {
  const t = texts[useLocale()].toolbar;
  return (
    <button
      type="button"
      className="btn btn-ghost btn-small"
      disabled={running}
      data-focus="add"
      onClick={onAdd}
    >
      <Icon name="plus" size={18} />
      {t.add}
    </button>
  );
}
