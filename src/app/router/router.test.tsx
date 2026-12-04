import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Link } from './Link';
import { navigate, usePathname, useSearchParam } from './router';

function CurrentPath(): React.JSX.Element {
  return <output>{usePathname()}</output>;
}

function Family(): React.JSX.Element {
  return <output>{useSearchParam('famille') ?? 'aucune'}</output>;
}

describe('router', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('gives the current path', () => {
    render(<CurrentPath />);

    expect(screen.getByRole('status')).toHaveTextContent('/');
  });

  it('updates on navigate, without reloading the page', () => {
    render(<CurrentPath />);

    act(() => {
      navigate('/pdf/fusionner');
    });

    expect(screen.getByRole('status')).toHaveTextContent('/pdf/fusionner');
    expect(window.location.pathname).toBe('/pdf/fusionner');
  });

  it('follows the back button', () => {
    render(<CurrentPath />);
    act(() => {
      navigate('/a');
    });

    act(() => {
      window.history.replaceState(null, '', '/b');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(screen.getByRole('status')).toHaveTextContent('/b');
  });

  it('handles a plain click on a link itself', async () => {
    render(
      <>
        <Link to="/pdf/decouper">Découper</Link>
        <CurrentPath />
      </>,
    );

    await userEvent.click(screen.getByRole('link', { name: 'Découper' }));

    expect(screen.getByRole('status')).toHaveTextContent('/pdf/decouper');
  });

  it('lets the browser handle a click with a modifier (new tab)', async () => {
    render(
      <>
        <Link to="/pdf/decouper">Découper</Link>
        <CurrentPath />
      </>,
    );

    await userEvent.keyboard('{Control>}');
    await userEvent.click(screen.getByRole('link', { name: 'Découper' }));

    expect(screen.getByRole('status')).toHaveTextContent('/');
  });

  it('moves focus to the top of the page after navigating', () => {
    render(<CurrentPath />);
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    act(() => {
      navigate('/x');
    });

    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('reads a parameter of the address, and follows its changes', () => {
    render(<Family />);
    expect(screen.getByRole('status')).toHaveTextContent('aucune');

    act(() => {
      navigate('/?famille=pdf');
    });

    expect(screen.getByRole('status')).toHaveTextContent('pdf');
  });
});
