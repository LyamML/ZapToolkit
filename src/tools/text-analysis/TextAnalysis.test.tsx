import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { TextAnalysis, type ClipboardAccess } from './TextAnalysis';
import { TextAnalysisSession, type Focus } from './TextAnalysisSession';
import { InProcessRemote } from './testRemote';

interface Setup {
  readonly locale?: Locale;
  readonly focus?: Focus;
  readonly clipboard?: ClipboardAccess | null;
}

function setup({ locale = 'en', focus = 'overview', clipboard }: Setup = {}) {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const writer = clipboard === null ? undefined : (clipboard ?? { writeText });
  const session = new TextAnalysisSession(new InProcessRemote(), focus, locale);
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <TextAnalysis session={session} clipboard={writer} />
    </LocaleContext.Provider>,
  );
  return { ...view, user, session, writeText };
}

const box = (): HTMLElement => screen.getByRole('textbox', { name: 'Text' });
const figure = (name: string): string =>
  screen.getByText(name, { selector: 'dt' }).parentElement?.querySelector('dd')?.textContent ?? '';

describe('TextAnalysis', () => {
  it('updates every count as the text is typed', async () => {
    const { user } = setup();
    await user.type(box(), 'Hello big world. Bye!');
    expect(figure('Words')).toBe('4');
    expect(figure('Characters')).toBe('21');
    expect(figure('Without spaces')).toBe('18');
    expect(figure('Sentences')).toBe('2');
    expect(figure('Paragraphs')).toBe('1');
    expect(figure('Lines')).toBe('1');
  });

  it('gives the reading and speaking time, and follows the pace', async () => {
    const { user } = setup({ focus: 'time' });
    await user.click(screen.getByRole('button', { name: 'Example' }));
    const before = screen.getByTestId('reading-time').textContent;
    expect(before).toMatch(/^\d+ s$/);
    const pace = screen.getAllByRole('spinbutton', { name: 'Words per minute' })[0];
    if (pace === undefined) throw new Error('No pace field');
    await user.clear(pace);
    await user.type(pace, '50');
    expect(screen.getByTestId('reading-time').textContent).not.toBe(before);
  });

  it('puts the section of the alias first', () => {
    setup({ focus: 'duplicates' });
    const headings = screen.getAllByRole('heading', { level: 2 }).map((node) => node.textContent);
    expect(headings[1]).toBe('Duplicated words');
  });

  it('checks the limit with a bar, and tells how many characters are too many', async () => {
    const { user } = setup({ focus: 'limits' });
    await user.click(screen.getByRole('radio', { name: 'SMS, 160' }));
    await user.click(box());
    await user.paste('a'.repeat(170));
    expect(screen.getByTestId('limit-text')).toHaveTextContent(
      '170 of 160 characters, 10 too many',
    );
    expect(screen.getByRole('meter', { name: 'Characters against the limit' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Your own' }));
    const custom = screen.getByRole('spinbutton', { name: 'Number of characters' });
    await user.clear(custom);
    await user.type(custom, '200');
    expect(screen.getByTestId('limit-text')).toHaveTextContent('170 of 200 characters, 30 left');
  });

  it('lists the doubled words, and the words without the common ones', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Example' }));
    expect(screen.getByTestId('duplicates-total')).toHaveTextContent('1 found');
    const words = screen.getByRole('region', { name: 'Most used words' });
    expect(within(words).queryByText('the')).not.toBeInTheDocument();
    await user.click(within(words).getByRole('checkbox'));
    expect(within(words).getByText('the')).toBeInTheDocument();
  });

  it('is in French on a French page, with French common words', async () => {
    const { user } = setup({ locale: 'fr' });
    await user.click(screen.getByRole('button', { name: 'Exemple' }));
    expect(screen.getByRole('region', { name: 'Mots en double' })).toHaveTextContent('le ×2');
    expect(screen.getByRole('region', { name: 'Compteurs' })).toBeInTheDocument();
  });

  it('copies the figures', async () => {
    const { user, writeText } = setup();
    await user.type(box(), 'one two');
    await user.click(screen.getByRole('button', { name: 'Copy the figures' }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Words: 2'));
    });
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });

  it('says so when the clipboard refuses', async () => {
    const { user } = setup({ clipboard: { writeText: () => Promise.reject(new Error('no')) } });
    await user.type(box(), 'one');
    await user.click(screen.getByRole('button', { name: 'Copy the figures' }));
    expect(await screen.findByText('Could not copy: your browser refused.')).toBeInTheDocument();
  });

  it('reads a dropped or chosen file, and refuses one that is not a text', async () => {
    const { container } = setup();
    const user = userEvent.setup({ applyAccept: false });
    const input = container.querySelector('input[type="file"]');
    if (!(input instanceof HTMLInputElement)) throw new Error('No file input');
    await user.upload(input, new File(['one two three'], 'note.txt', { type: 'text/plain' }));
    await waitFor(() => {
      expect(figure('Words')).toBe('3');
    });
    expect(screen.getByText('Text of note.txt')).toBeInTheDocument();
    await user.upload(
      input,
      new File([new Uint8Array([0x89, 0x50, 0, 0x47])], 'pic.png', { type: 'image/png' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('does not look like a text file');
  });

  it('clears the text', async () => {
    const { user } = setup();
    await user.type(box(), 'abc');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(box()).toHaveValue('');
    expect(figure('Words')).toBe('0');
  });
});
