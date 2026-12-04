import type { AnchorHTMLAttributes, MouseEvent } from 'react';

import { navigate } from './router';

interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  readonly to: string;
}

/** A real link (open in a new tab works), handled without reloading on a plain click. */
export function Link({ to, onClick, children, ...rest }: LinkProps): React.JSX.Element {
  function handleClick(event: MouseEvent<HTMLAnchorElement>): void {
    onClick?.(event);
    const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (event.defaultPrevented || event.button !== 0 || modified) {
      return;
    }
    event.preventDefault();
    navigate(to);
  }

  return (
    <a href={to} {...rest} onClick={handleClick}>
      {children}
    </a>
  );
}
