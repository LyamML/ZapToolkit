import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { HTTP_STATUSES } from '../../engines/http-status/httpStatuses';
import { HttpStatusReference, type ClipboardAccess } from './HttpStatusReference';
import { HttpStatusSession } from './HttpStatusSession';

interface Setup {
  readonly locale?: Locale;
  readonly selected?: number;
  readonly clipboard?: ClipboardAccess | null;
}

function setup({ locale = 'en', selected, clipboard }: Setup = {}) {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const writer = clipboard === null ? undefined : (clipboard ?? { writeText });
  const session = new HttpStatusSession(HTTP_STATUSES, selected);
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <HttpStatusReference session={session} clipboard={writer} />
    </LocaleContext.Provider>,
  );
  return { ...view, user, session, writeText };
}

const searchBox = (): HTMLElement => screen.getByRole('searchbox', { name: 'Search' });

describe('HttpStatusReference', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('lists every code at first, with none open', () => {
    setup();
    expect(screen.getByText(`${String(HTTP_STATUSES.all.length)} codes`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^404\s*Not Found/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: /Not Found/ })).not.toBeInTheDocument();
  });

  it('narrows the list as a number, a name or words are typed', async () => {
    const { user } = setup();
    await user.type(searchBox(), 'rate limit');
    expect(screen.getByRole('button', { name: /^429\s*Too Many Requests/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^404/ })).not.toBeInTheDocument();
    await user.clear(searchBox());
    await user.type(searchBox(), '30');
    expect(
      screen.getByText(`${String(HTTP_STATUSES.search('30').length)} codes`),
    ).toBeInTheDocument();
  });

  it('says so when nothing matches', async () => {
    const { user } = setup();
    await user.type(searchBox(), 'zzzz');
    expect(screen.getByText(/No code matches/)).toBeInTheDocument();
    expect(screen.getByText('0 codes')).toBeInTheDocument();
  });

  it('filters by class and lets the same class be pressed again to clear it', async () => {
    const { user } = setup();
    const group = screen.getByRole('group', { name: 'Class' });
    await user.click(within(group).getByRole('button', { name: /^3xx/ }));
    expect(screen.queryByRole('button', { name: /^404/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^301\s*Moved Permanently/ })).toBeInTheDocument();
    expect(within(group).getByRole('button', { name: /^3xx/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(within(group).getByRole('button', { name: /^3xx/ }));
    expect(screen.getByRole('button', { name: /^404\s*Not Found/ })).toBeInTheDocument();
  });

  it('opens a code, names it on the address, and puts focus on it', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /^401\s*Unauthorized/ }));
    const detail = screen.getByRole('region', { name: /401\s*Unauthorized/ });
    expect(within(detail).getByText(/not authenticated/)).toBeInTheDocument();
    expect(within(detail).getByText('RFC 9110 §15.5.2')).toBeInTheDocument();
    expect(within(detail).getByText('No')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/developer/http-status/401');
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: /401/ })).toHaveFocus();
    });
  });

  it('jumps to a neighbour from the detail', async () => {
    const { user } = setup({ selected: 401 });
    const detail = screen.getByRole('region', { name: /401/ });
    await user.click(within(detail).getByRole('button', { name: '403 Forbidden' }));
    expect(screen.getByRole('region', { name: /403\s*Forbidden/ })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/developer/http-status/403');
  });

  it('opens at the code of the address without taking the focus', () => {
    setup({ selected: 404 });
    expect(screen.getByRole('region', { name: /404\s*Not Found/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /404/ })).not.toHaveFocus();
  });

  it('marks an unofficial code and its origin, with no RFC', () => {
    setup({ selected: 499 });
    const detail = screen.getByRole('region', { name: /499/ });
    expect(within(detail).getByText('Unofficial, from nginx')).toBeInTheDocument();
    expect(within(detail).getByText('Not in the IANA registry')).toBeInTheDocument();
  });

  it('says there is no such code for an unknown one', () => {
    setup({ selected: 999 });
    expect(screen.getByText('There is no code 999 in this reference.')).toBeInTheDocument();
  });

  it('closes the detail and leaves the address of the reference', async () => {
    const { user } = setup({ selected: 404 });
    await user.click(screen.getByRole('button', { name: 'Close the details' }));
    expect(screen.queryByRole('region', { name: /404/ })).not.toBeInTheDocument();
    expect(window.location.pathname).toBe('/developer/http-status');
  });

  it('copies the code and its phrase, from the detail and from a row', async () => {
    const { user, writeText } = setup({ selected: 404 });
    const detail = screen.getByRole('region', { name: /404/ });
    await user.click(within(detail).getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenLastCalledWith('404 Not Found');
    expect(within(detail).getByRole('button', { name: 'Copied' })).toBeInTheDocument();
    expect(await screen.findByText('404 Not Found copied.')).toBeInTheDocument();
    const rows = screen.getAllByRole('button', { name: 'Copy 301 Moved Permanently' });
    await user.click(rows[0] as HTMLElement);
    expect(writeText).toHaveBeenLastCalledWith('301 Moved Permanently');
  });

  it('offers the text to copy by hand when the clipboard refuses or is missing', async () => {
    const refusing = { writeText: () => Promise.reject(new Error('denied')) };
    const first = setup({ selected: 404, clipboard: refusing });
    await first.user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The clipboard refused');
    expect(screen.getByRole('textbox', { name: 'Code and phrase to copy' })).toHaveValue(
      '404 Not Found',
    );
    first.unmount();

    const second = setup({ selected: 410, clipboard: null });
    await second.user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(screen.getByRole('textbox', { name: 'Code and phrase to copy' })).toHaveValue(
      '410 Gone',
    );
  });

  it('speaks French, with the explanations of that language', () => {
    setup({ locale: 'fr', selected: 403 });
    expect(screen.getByRole('searchbox', { name: 'Rechercher' })).toBeInTheDocument();
    expect(screen.getByText('Ce que ça veut dire')).toBeInTheDocument();
    expect(screen.getByText(/je sais qui tu es, et non/)).toBeInTheDocument();
    expect(screen.getByText('Mis en cache par défaut')).toBeInTheDocument();
  });
});
