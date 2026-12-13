import { Icon } from '../../ui/icons';
import type { UnitTexts } from './texts';

/** What a Copy button shows: its icon, then a tick and « Copié » for 2 s (spec 2.1, point 6). */
export function CopyLabel({
  copied,
  t,
}: {
  readonly copied: boolean;
  readonly t: UnitTexts;
}): React.JSX.Element {
  if (!copied) return <Icon name="copy" size={18} />;
  return (
    <>
      <Icon name="check" size={18} />
      <span className="unit-copied" aria-hidden="true">
        {t.copied}
      </span>
    </>
  );
}
