import { Icon } from '../../ui/icons';
import type { Copier } from './useCopier';

interface CopyButtonProps {
  readonly copier: Copier;
  readonly text: string;
  /** Tells this button from the others, for its « Copied ». */
  readonly id: string;
  /** What is copied, for the message read aloud. */
  readonly name: string;
  readonly label: string;
  readonly copiedLabel: string;
  /** The accessible name when it has to say more than the label. */
  readonly accessibleName?: string;
  readonly disabled?: boolean;
  /** Only the icon, with its name as a tooltip. */
  readonly iconOnly?: boolean;
}

/** A button that copies a text, and says « Copied » for a moment. */
export function CopyButton({
  copier,
  text,
  id,
  name,
  label,
  copiedLabel,
  accessibleName,
  disabled = false,
  iconOnly = false,
}: CopyButtonProps): React.JSX.Element {
  const done = copier.copied === id;
  const shown = done ? copiedLabel : label;
  return (
    <button
      type="button"
      className="btn btn-ghost btn-small"
      disabled={disabled}
      aria-label={done ? `${copiedLabel} · ${name}` : (accessibleName ?? `${label} · ${name}`)}
      title={iconOnly ? (accessibleName ?? label) : undefined}
      onClick={() => {
        copier.copy(text, id, name);
      }}
    >
      <Icon name={done ? 'check' : 'copy'} size={16} />
      {!iconOnly && shown}
    </button>
  );
}
