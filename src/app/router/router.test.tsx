import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Link } from './Link';
import { isQuietChange, navigate, replacePath, setLeaveGuard, usePathname } from './router';

function CurrentPath(): React.JSX.Element {
  return <output>{usePathname()}</output>;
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

  it('replaces the address in place, quietly, once', () => {
    render(<CurrentPath />);
    const entries = window.history.length;

    act(() => {
      replacePath('/files-and-security/passwords/pin');
    });

    expect(screen.getByRole('status')).toHaveTextContent('/files-and-security/passwords/pin');
    expect(window.history.length).toBe(entries);
    expect(isQuietChange('/files-and-security/passwords/pin')).toBe(true);
    expect(isQuietChange('/files-and-security/passwords/pin')).toBe(false);
  });

  it('scrolls to the part of the page named after #', async () => {
    const scrollIntoView = vi.fn();
    render(
      <>
        <CurrentPath />
        <h2 id="a-propos">À propos</h2>
      </>,
    );
    const heading = screen.getByRole('heading', { name: 'À propos' });
    heading.scrollIntoView = scrollIntoView;

    act(() => {
      navigate('/#a-propos');
    });

    expect(screen.getByRole('status')).toHaveTextContent('/');
    await vi.waitFor(() => {
      expect(scrollIntoView).toHaveBeenCalled();
    });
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

  it('calls onNavigate only when it navigates itself', () => {
    const onNavigate = vi.fn();
    render(
      <Link to="/developer/convert" onNavigate={onNavigate}>
        Convert
      </Link>,
    );
    const link = screen.getByRole('link', { name: 'Convert' });

    // New tab or window: the browser's own handling, left out in jsdom.
    fireEvent.click(link, { ctrlKey: true });
    fireEvent.click(link, { metaKey: true });
    fireEvent.click(link, { shiftKey: true });
    fireEvent.click(link, { button: 1 });
    expect(onNavigate).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/');

    fireEvent.click(link);
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe('/developer/convert');
  });

  it('stays on the page when onNavigate says no', () => {
    render(
      <Link to="/data/csv" onNavigate={() => false}>
        Workshop
      </Link>,
    );
    fireEvent.click(screen.getByRole('link', { name: 'Workshop' }));
    expect(window.location.pathname).not.toBe('/data/csv');
  });

  it('moves focus to the top of the page after navigating', () => {
    render(<CurrentPath />);
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    act(() => {
      navigate('/x');
    });

    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  describe('leave guard', () => {
    afterEach(() => {
      setLeaveGuard(undefined);
    });

    it('stays on the page when the guard says no, and goes when it says yes', () => {
      render(<CurrentPath />);
      let answer = false;
      const guard = vi.fn(() => answer);
      setLeaveGuard(guard);
      act(() => {
        navigate('/settings');
      });
      expect(window.location.pathname).toBe('/');
      expect(guard).toHaveBeenCalledTimes(1);
      answer = true;
      act(() => {
        navigate('/settings');
      });
      expect(screen.getByRole('status')).toHaveTextContent('/settings');
    });

    it('takes the browser back to the page when the guard refuses a Back', () => {
      render(<CurrentPath />);
      act(() => {
        navigate('/pdf/edit');
      });
      setLeaveGuard(() => false);
      act(() => {
        window.history.replaceState(null, '', '/');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
      expect(window.location.pathname).toBe('/pdf/edit');
      expect(screen.getByRole('status')).toHaveTextContent('/pdf/edit');
    });

    it('does not ask when the guard is gone', () => {
      const guard = vi.fn(() => false);
      setLeaveGuard(guard);
      setLeaveGuard(undefined);
      act(() => {
        navigate('/data');
      });
      expect(guard).not.toHaveBeenCalled();
      expect(window.location.pathname).toBe('/data');
    });
  });
});
