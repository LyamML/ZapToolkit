import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { Characters, type ClipboardAccess } from './Characters';
import { CharactersSession, INLINE_LIMIT, TABLE_PAGE } from './CharactersSession';
import { InProcessRemote } from './testRemote';

interface Setup {
  readonly locale?: Locale;
  readonly mode?: 'whitespace' | 'characters';
  readonly clipboard?: ClipboardAccess | null;
}

function setup({ locale = 'en', mode = 'whitespace', clipboard }: Setup = {}) {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const writer = clipboard === null ? undefined : (clipboard ?? { writeText });
  const session = new CharactersSession(new InProcessRemote(), mode);
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <Characters session={session} clipboard={writer} />
    </LocaleContext.Provider>,
  );
  return { ...view, user, session, writeText };
}

const textbox = (name = 'Text'): HTMLTextAreaElement =>
  screen.getByRole<HTMLTextAreaElement>('textbox', { name });

/** Puts a text in the box: a paste when it has a CR (the box would lose it), else a change. */
function paste(text: string): void {
  if (text.includes('\r')) {
    fireEvent.paste(textbox(), { clipboardData: { getData: () => text } });
  } else {
    fireEvent.change(textbox(), { target: { value: text } });
  }
}

describe('Characters', () => {
  it('shows nothing to inspect until there is a text', () => {
    setup();
    expect(screen.getByText('Nothing to show yet.')).toBeInTheDocument();
    expect(screen.queryByText('Spaces, breaks and invisible characters')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove invisible characters' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Copy the text' })).toBeDisabled();
  });

  it('shows the invisible characters as marks, and counts them by kind', () => {
    setup();
    paste('x y\u00a0z\u200b');
    const visible = screen.getByLabelText('The text, with its invisible characters shown');
    expect(within(visible).getByText('NBSP')).toBeInTheDocument();
    expect(within(visible).getByText('ZWSP')).toBeInTheDocument();
    expect(within(visible).getAllByText('·')).toHaveLength(1);
    const kinds = screen.getByRole('list', { name: 'Spaces, breaks and invisible characters' });
    expect(within(kinds).getByText('No-break spaces')).toBeInTheDocument();
    expect(within(kinds).getByText('Zero-width spaces')).toBeInTheDocument();
  });

  it('gives the four lengths', async () => {
    const { session } = setup();
    session.setText('aé\u{1f600}');
    await waitFor(() => {
      expect(screen.getByText('UTF-8 bytes').nextElementSibling).toHaveTextContent('7');
    });
    expect(screen.getByText('Characters', { selector: 'dt' }).nextElementSibling).toHaveTextContent(
      '3',
    );
    expect(screen.getByText('UTF-16 units').nextElementSibling).toHaveTextContent('4');
    expect(screen.getByText('Code points').nextElementSibling).toHaveTextContent('3');
  });

  it('tells a CR LF from a lone LF and a lone CR, as pasted', () => {
    setup();
    paste('a\r\nb\nc\rd');
    expect(textbox().value).toBe('a\nb\nc\nd');
    const kinds = screen.getByRole('list', { name: 'Spaces, breaks and invisible characters' });
    expect(within(kinds).getByText('CR + LF pairs (Windows)').parentElement).toHaveTextContent('1');
    expect(within(kinds).getByText('Line feeds (LF)').parentElement).toHaveTextContent('1');
    expect(within(kinds).getByText('Carriage returns (CR)').parentElement).toHaveTextContent('1');
  });

  it('keeps the CR of a pasted text when the text is edited after', async () => {
    const { user, session } = setup();
    paste('a\r\nb');
    await user.type(textbox(), 'X');
    expect(session.getState().text).toBe('a\r\nbX');
  });

  it('shows a table of the characters: code points, name, category and bytes', async () => {
    const { user } = setup();
    paste('a\u00a0éக');
    await user.click(screen.getByRole('radio', { name: 'Characters' }));
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows).toHaveLength(5);
    const nbsp = within(rows[2] as HTMLElement);
    expect(nbsp.getByText('U+00A0')).toBeInTheDocument();
    expect(nbsp.getByText('NO-BREAK SPACE')).toBeInTheDocument();
    expect(nbsp.getByText('C2 A0')).toBeInTheDocument();
    expect(nbsp.getByText('00A0')).toBeInTheDocument();
    expect(nbsp.getByText(/Zs/)).toBeInTheDocument();
    expect(within(rows[3] as HTMLElement).getByText('C3 A9')).toBeInTheDocument();
    // A character this tool has no name for says so.
    expect(within(rows[4] as HTMLElement).getByText('no name known')).toBeInTheDocument();
  });

  it('lists the characters of a long text a page at a time', async () => {
    const { user, session } = setup({ mode: 'characters' });
    session.setText('a'.repeat(TABLE_PAGE + 5));
    expect(await screen.findAllByRole('row')).toHaveLength(TABLE_PAGE + 1);
    expect(
      screen.getByText(`Characters 1 to ${String(TABLE_PAGE)} of ${String(TABLE_PAGE + 5)}`),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getAllByRole('row')).toHaveLength(6);
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(screen.getAllByRole('row')).toHaveLength(TABLE_PAGE + 1);
  });

  it('warns of a Cyrillic lookalike in a Latin text, in the table too', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Try an example' }));
    expect(screen.getByText(/is Cyrillic and looks like the Latin “a”/)).toBeInTheDocument();
    expect(screen.getByText('1 word mixes alphabets.')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Characters' }));
    expect(screen.getByText('Looks like the Latin letter “a”')).toBeInTheDocument();
  });

  it('has nothing to warn of in a plain text', async () => {
    const { user } = setup();
    await user.type(textbox(), 'Plain text');
    expect(
      screen.getByText('No lookalike letter and no word mixing alphabets.'),
    ).toBeInTheDocument();
  });

  it('looks at the selected part only', () => {
    setup();
    paste('abc\u00a0def');
    const box = textbox();
    box.setSelectionRange(3, 4);
    fireEvent.select(box);
    expect(
      screen.getByText('Looking at the selected part only: 1 characters.'),
    ).toBeInTheDocument();
    box.setSelectionRange(2, 2);
    fireEvent.select(box);
    expect(screen.queryByText(/selected part only/)).not.toBeInTheDocument();
  });

  it('cleans up, says what it did, and undoes it', async () => {
    const { user, session } = setup();
    paste('a\u200bb\u200bc');
    await user.click(screen.getByRole('button', { name: 'Remove invisible characters' }));
    expect(session.getState().text).toBe('abc');
    expect(textbox().value).toBe('abc');
    expect(screen.getAllByText('2 invisible characters removed.').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(textbox().value).toBe('a\u200bb\u200bc');
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
  });

  it('replaces special spaces, normalises and writes the line endings chosen', async () => {
    const { user, session } = setup();
    paste('é\u00a0x\r\ny');
    await user.click(screen.getByRole('button', { name: 'Replace special spaces' }));
    expect(session.getState().text).toBe('é x\r\ny');
    await user.click(screen.getByRole('button', { name: 'Normalise' }));
    expect(session.getState().text).toBe('é x\r\ny');
    await user.selectOptions(screen.getByLabelText('Line ending'), 'CRLF (Windows)');
    await user.click(screen.getByRole('button', { name: 'Line endings' }));
    expect(screen.getAllByText('Every line break already is CRLF.').length).toBeGreaterThan(0);
    await user.selectOptions(screen.getByLabelText('Line ending'), 'LF (Linux, Mac)');
    await user.click(screen.getByRole('button', { name: 'Line endings' }));
    expect(session.getState().text).toBe('é x\ny');
    await user.selectOptions(screen.getByLabelText('Normal form'), 'NFD (decomposed)');
    await user.click(screen.getByRole('button', { name: 'Normalise' }));
    expect(session.getState().text).toBe('é x\ny');
  });

  it('copies the text as it is, and says so', async () => {
    const { user, writeText } = setup();
    paste('a\r\nb');
    await user.click(screen.getByRole('button', { name: 'Copy the text' }));
    expect(writeText).toHaveBeenCalledWith('a\r\nb');
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
    expect(screen.getAllByText('Text copied.').length).toBeGreaterThan(0);
  });

  it('cannot copy where there is no clipboard', () => {
    setup({ clipboard: null });
    paste('a');
    expect(screen.getByRole('button', { name: 'Copy the text' })).toBeDisabled();
  });

  it('says when the copy fails', async () => {
    const { user } = setup({ clipboard: { writeText: () => Promise.reject(new Error('no')) } });
    paste('a');
    await user.click(screen.getByRole('button', { name: 'Copy the text' }));
    expect(await screen.findAllByText(/Copy failed/)).not.toHaveLength(0);
  });

  it('switches between the visible text and the table, and the address follows', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('radio', { name: 'Characters' }));
    expect(window.location.pathname).toBe('/developer/characters');
    await user.click(screen.getByRole('radio', { name: 'Visible text' }));
    expect(window.location.pathname).toBe('/developer/characters/whitespace');
  });

  it('shows a big text a page at a time, read by the worker', async () => {
    const { session } = setup();
    session.setText('x\u00a0'.repeat(INLINE_LIMIT));
    expect(await screen.findByText(/Characters 1 to 5,000 of 40,000/)).toBeInTheDocument();
  });

  it('says when a text cannot be read', async () => {
    const session = new CharactersSession(
      {
        inspect: () => Promise.reject(new Error('stuck')),
        clean: () => Promise.reject(new Error('stuck')),
      },
      'whitespace',
    );
    render(
      <LocaleContext.Provider value="en">
        <Characters session={session} clipboard={undefined} />
      </LocaleContext.Provider>,
    );
    session.setText('x'.repeat(INLINE_LIMIT + 1));
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be read/);
  });

  it('speaks French', async () => {
    const { user } = setup({ locale: 'fr' });
    await user.click(screen.getByRole('button', { name: 'Essayer un exemple' }));
    expect(screen.getByText('Espaces insécables')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retirer les caractères invisibles' })).toBeEnabled();
    expect(screen.getByText(/est du cyrillique et ressemble au « a » latin/)).toBeInTheDocument();
  });
});
