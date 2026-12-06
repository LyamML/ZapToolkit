import type { AnchorHTMLAttributes, MouseEvent } from 'react';

import { navigate } from './router';

interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  readonly to: string;
  /**
   * Called only when the link navigates itself (plain click): not when the browser opens
   * it in a new tab or window, where `onClick` still runs.
   */
  readonly onNavigate?: () => void;
}

/** A real link (open in a new tab works), handled without reloading on a plain click. */
export function Link({ to, onClick, onNavigate, children, ...rest }: LinkProps): React.JSX.Element {
  function handleClick(event: MouseEvent<HTMLAnchorElement>): void {
    onClick?.(event);
    const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (event.defaultPrevented || event.button !== 0 || modified) {
      return;
    }
    event.preventDefault();
    onNavigate?.();
    navigate(to);
  }

  return (
    <a href={to} {...rest} onClick={handleClick}>
      {children}
    </a>
  );
}
