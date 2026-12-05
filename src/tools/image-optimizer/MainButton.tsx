import { Icon } from '../../ui/icons';
import type { MainAction, MainButtonState } from './mainAction';

/** The main button of the toolbar, or of the bar at the bottom of a phone. */
export function MainButton({
  button,
  narrow,
  onClick,
}: {
  readonly button: MainButtonState;
  readonly narrow: boolean;
  readonly onClick: (action: MainAction) => void;
}): React.JSX.Element {
  return (
    <button
      type="button"
      className={narrow ? 'btn btn-accent img-bottom-main' : 'btn btn-accent'}
      disabled={button.disabled}
      data-focus="main"
      onClick={() => {
        onClick(button.action);
      }}
    >
      <Icon name={button.icon} size={18} />
      {button.label}
    </button>
  );
}
