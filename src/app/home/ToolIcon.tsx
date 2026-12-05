import { Icon, type IconName } from '../../ui/icons';
import type { Tint } from '../catalog/Catalog';

/**
 * Icon size for each square: tiny 26 px, small 32, medium 36, regular and card 40
 * (home.css); a card's glyph is a little smaller, as in the family pages mock-up.
 */
const GLYPH = { tiny: 15, small: 18, medium: 20, regular: 22, card: 20 } as const;

interface ToolIconProps {
  readonly icon: IconName;
  readonly tint: Tint;
  /** `tiny`: the sidebar; `small`: lists; `medium`: cards; `regular`: tiles; `card`: family pages. */
  readonly size?: keyof typeof GLYPH;
}

/** A line icon in a rounded square tinted with the colour of its family. */
export function ToolIcon({ icon, tint, size = 'regular' }: ToolIconProps): React.JSX.Element {
  return (
    <span className={`tool-icon tool-icon-${size} tint-${tint}`}>
      <Icon name={icon} size={GLYPH[size]} />
    </span>
  );
}
