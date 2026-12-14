import { Icon } from '../../ui/icons';

/** The « Copier » button of a result line: a tick for two seconds once copied. */
export function CopyButton({
  label,
  done,
  onClick,
}: {
  readonly label: string;
  readonly done: boolean;
  readonly onClick: () => void;
}): React.JSX.Element {
  return (
    <button
      type="button"
      className="icon-button dates-copy"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Icon name={done ? 'check' : 'copy'} size={18} />
    </button>
  );
}
