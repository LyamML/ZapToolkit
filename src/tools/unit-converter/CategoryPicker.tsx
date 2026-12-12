import type { CategoryId } from '../../engines/units/UnitCatalog';
import { CategoryBar } from './CategoryBar';
import { CategoryMenu } from './CategoryMenu';

interface CategoryPickerProps {
  readonly current: CategoryId;
  readonly label: string;
  readonly buttonLabel: string;
  readonly panelId: string;
  readonly onSelect: (category: CategoryId) => void;
}

/**
 * The choice of the category (D-069 § 1, owner's choice): the bar of tiles on a computer,
 * the menu button on a phone. Both show the same state; unit-converter.css shows one or the
 * other at the width where the site's bottom bar replaces the sidebar (900 px, D-049).
 */
export function CategoryPicker(props: CategoryPickerProps): React.JSX.Element {
  return (
    <>
      <div className="unit-picker-wide">
        <CategoryBar
          current={props.current}
          label={props.label}
          panelId={props.panelId}
          onSelect={props.onSelect}
        />
      </div>
      <div className="unit-picker-narrow">
        <CategoryMenu
          current={props.current}
          label={props.label}
          buttonLabel={props.buttonLabel}
          onSelect={props.onSelect}
        />
      </div>
    </>
  );
}
