import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import type { PresetId } from '../../engines/text-clean/presets';
import { Cleaner, type ClipboardAccess } from './Cleaner';
import { CleanerSession } from './CleanerSession';
import { InProcessRemote } from './testRemote';

interface Setup {
  readonly locale?: Locale;
  readonly preset?: PresetId;
  readonly clipboard?: ClipboardAccess | null;
}

function setup({ locale = 'en', preset = 'tidy', clipboard }: Setup = {}) {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const writer = clipboard === null ? undefined : (clipboard ?? { writeText });
  const onSave = vi.fn<(text: string, name: string) => void>();
  const session = new CleanerSession(new InProcessRemote(), preset, locale);
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <Cleaner session={session} clipboard={writer} onSave={onSave} />
    </LocaleContext.Provider>,
  );
  return { ...view, user, session, writeText, onSave };
}

const box = (): HTMLElement => screen.getByRole('textbox', { name: 'Text to clean' });
const result = (): HTMLTextAreaElement =>
  screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Cleaned text' });

describe('Cleaner', () => {
  it('shows the cleaned text as the text is typed, and keeps the text as it is', async () => {
    const { user } = setup();
    await user.type(box(), 'a   b  ');
    expect(result().value).toBe('a b');
    expect((box() as HTMLTextAreaElement).value).toBe('a   b  ');
  });

  it('starts with the rules of its preset ticked', () => {
    setup({ preset: 'remove-duplicate-lines' });
    expect(screen.getByRole('checkbox', { name: /Remove duplicate lines/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Squeeze runs of spaces/ })).not.toBeChecked();
  });

  it('applies a rule when it is ticked and counts what it changed', async () => {
    const { user } = setup({ preset: 'smart-quotes' });
    await user.click(screen.getByRole('button', { name: 'Example' }));
    const steps = within(screen.getByRole('region', { name: 'What changed' }));
    expect(steps.getByText(/quotes rewritten/)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Remove emoji' }));
    expect(steps.getByText('1 emoji removed')).toBeInTheDocument();
    expect(result().value).not.toContain('😀');
  });

  it('shows the lines before and after, with the lost parts marked', async () => {
    const { user, container } = setup({ preset: 'remove-extra-spaces' });
    await user.type(box(), 'keep  two');
    const table = within(screen.getByRole('table'));
    expect(table.getByText('Before')).toBeInTheDocument();
    expect(table.getByText('After')).toBeInTheDocument();
    expect(container.querySelector('del')).not.toBeNull();
  });

  it('says when the rules change nothing', async () => {
    const { user } = setup();
    await user.type(box(), 'already clean');
    expect(screen.getByTestId('identical')).toBeInTheDocument();
  });

  it('chooses the order of the lines, and draws the shuffle again', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('radio', { name: 'Shuffle' }));
    const again = screen.getByRole('button', { name: 'Shuffle again' });
    await user.type(box(), '1');
    await user.click(again);
    await user.click(screen.getByRole('radio', { name: 'Sort A to Z' }));
    expect(screen.queryByRole('button', { name: 'Shuffle again' })).toBeNull();
  });

  it('keeps French spaces only with the rule that turns spaces plain', () => {
    setup({ locale: 'fr', preset: 'pdf-text' });
    expect(
      screen.getByRole('checkbox', { name: /garder l’espace insécable de la typographie/ }),
    ).toBeEnabled();
  });

  it('copies the result and downloads it', async () => {
    const { user, writeText, onSave } = setup();
    expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled();
    await user.type(box(), 'x  ');
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledWith('x');
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Download .txt' }));
    expect(onSave).toHaveBeenCalledWith('x', 'cleaned.txt');
  });

  it('names the download after the file it read', async () => {
    const { user, onSave, session } = setup();
    await session.loadFile(new File(['a '], 'notes.md', { type: 'text/plain' }));
    expect(await screen.findByText('Text of notes.md')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Download .txt' }));
    expect(onSave).toHaveBeenCalledWith('a', 'notes-cleaned.txt');
  });

  it('says so when the browser refuses to copy', async () => {
    const { user } = setup({ clipboard: { writeText: () => Promise.reject(new Error('no')) } });
    await user.type(box(), 'x');
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByText('Could not copy: your browser refused.')).toBeInTheDocument();
  });

  it('is written in French on a French page', () => {
    setup({ locale: 'fr' });
    expect(screen.getByRole('textbox', { name: 'Texte à nettoyer' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ce qui a changé' })).toBeInTheDocument();
  });

  it('refuses a file that is not text', async () => {
    const { session } = setup();
    await session.loadFile(new File(['a\u0000b'], 'x.bin'));
    expect(await screen.findByRole('alert')).toHaveTextContent('does not look like a text file');
  });

  it('clears the text', async () => {
    const { user } = setup();
    await user.type(box(), 'abc');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(result().value).toBe('');
  });
});
