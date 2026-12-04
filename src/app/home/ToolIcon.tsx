import { Icon, type IconName } from '../../ui/icons';
import type { Tint } from '../catalog/Catalog';

interface ToolIconProps {
  readonly icon: IconName;
  readonly tint: Tint;
  /** `small`: the 32 px square in front of a family title. */
  readonly size?: 'regular' | 'small';
}

/** A line icon in a rounded square tinted with the colour of its family. */
export function ToolIcon({ icon, tint, size = 'regular' }: ToolIconProps): React.JSX.Element {
  const small = size === 'small';
  return (
    <span className={`tool-icon tint-${tint}${small ? ' tool-icon-small' : ''}`}>
      <Icon name={icon} size={small ? 18 : 22} />
    </span>
  );
}
