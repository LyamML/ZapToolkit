import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { Diff, type ClipboardAccess } from './Diff';
import { DiffSession, type DiffMode } from './DiffSession';
import { InProcessDiff } from './testWorker';

interface Setup {
  readonly locale?: Locale;
  readonly mode?: DiffMode;
  readonly clipboard?: ClipboardAccess | null;
}

function setup({ locale = 'en', mode = 'text', clipboard }: Setup = {}) {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const writer = clipboard === null ? undefined : (clipboard ?? { writeText });
  const session = new DiffSession(new InProcessDiff(), mode);
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <Diff session={session} clipboard={writer} />
    </LocaleContext.Provider>,
  );
  return { ...view, user, session, writeText };
}

const results = (name = 'Differences'): HTMLElement => screen.getByRole('region', { name });

describe('Diff', () => {
  it('waits for two texts, then shows the changed words side by side', async () => {
    const { user, session } = setup();
    expect(within(results()).getByText(/Paste or open a text on each side/)).toBeInTheDocument();
    await user.click(screen.getByRole('textbox', { name: 'Original' }));
    await user.paste('the quick brown fox\nsame\n');
    session.setText('new', 'the quick red fox\nsame\n');
    expect(await within(results()).findByText('brown', { selector: 'del' })).toBeInTheDocument();
    expect(within(results()).getByText('red', { selector: 'ins' })).toBeInTheDocument();
    expect(within(results()).getByText('1 changed')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Lines: 0 added, 0 removed, 1 changed.');
  });

  it('shows one column in the unified view, removed lines before added ones', async () => {
    const { user, session } = setup();
    session.setText('old', 'a\nb\n');
    session.setText('new', 'a\nc\nd\n');
    await within(results()).findByText('1 added');
    await user.click(screen.getByRole('radio', { name: 'Unified' }));
    const rows = within(results()).getAllByRole('row').slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      '11a',
      '2−Removedb',
      '2+Addedc',
      '3+Addedd',
    ]);
  });

  it('says when the texts are identical, spaces aside when asked', async () => {
    const { user, session } = setup();
    session.setText('old', 'a  b');
    session.setText('new', 'a b');
    await within(results()).findByText('1 changed');
    await user.click(screen.getByRole('checkbox', { name: 'Ignore spaces' }));
    expect(
      await within(results()).findByText('The two texts are the same, spaces or case aside.'),
    ).toBeInTheDocument();
  });

  it('folds the unchanged lines far from a change, and unfolds them', async () => {
    const { user, session } = setup();
    const lines = Array.from({ length: 30 }, (_, i) => `line ${String(i + 1)}`).join('\n');
    session.setText('old', lines);
    session.setText('new', lines.replace('line 15', 'line fifteen'));
    const fold = await within(results()).findByRole('button', { name: 'Show 11 unchanged lines' });
    await user.click(fold);
    expect(within(results()).getAllByText('line 2')).toHaveLength(2);
  });

  it('copies the result as a unified patch, named after the files', async () => {
    const { user, session, writeText } = setup();
    await session.openFile('old', new File(['a\nb\n'], 'notes.txt'));
    session.setText('new', 'a\nB\n');
    await user.click(await within(results()).findByRole('button', { name: 'Copy as patch' }));
    expect(writeText).toHaveBeenCalledWith(
      '--- a/notes.txt\n+++ b/changed\n@@ -1,2 +1,2 @@\n a\n-b\n+B\n',
    );
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Patch copied.');
  });

  it('opens a file from the computer on a side, and says when it is not a text', async () => {
    const { user } = setup();
    await user.upload(
      screen.getByLabelText('Open a file · Changed'),
      new File(['hello\n'], 'hello.txt'),
    );
    expect(screen.getByRole('textbox', { name: 'Changed' })).toHaveValue('hello\n');
    expect(screen.getByText('hello.txt')).toBeInTheDocument();
    await user.upload(
      screen.getByLabelText('Open a file · Original'),
      new File([new Uint8Array([1, 0, 2])], 'x.bin'),
    );
    expect(screen.getByRole('alert')).toHaveTextContent('x.bin is not a text file.');
  });

  it('lists the values that changed between two JSON documents', async () => {
    const { user } = setup({ mode: 'json' });
    await user.click(screen.getByRole('button', { name: 'Try with an example' }));
    expect(await within(results()).findByText('$.version')).toBeInTheDocument();
    expect(within(results()).getByText('$.scripts.test')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Ignore spaces' })).not.toBeInTheDocument();
  });

  it('says where a JSON document does not read', async () => {
    const { session } = setup({ mode: 'json' });
    session.setText('old', '{}');
    session.setText('new', '{\n  "a": 1,\n}');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /^Changed: Line 3, column 1 · Extra comma before/,
    );
    expect(screen.getByRole('textbox', { name: 'Changed' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('switches between texts and JSON, and the address follows', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('radio', { name: 'JSON' }));
    expect(window.location.pathname).toBe('/developer/diff/json');
    await user.click(screen.getByRole('radio', { name: 'Texts' }));
    expect(window.location.pathname).toBe('/developer/diff');
  });

  it('swaps and clears the two texts', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Try with an example' }));
    const original = screen.getByRole('textbox', { name: 'Original' });
    const before = (original as HTMLTextAreaElement).value;
    await user.click(screen.getByRole('button', { name: 'Swap' }));
    expect(screen.getByRole('textbox', { name: 'Changed' })).toHaveValue(before);
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(original).toHaveValue('');
    expect(original).toHaveFocus();
  });

  it('speaks French', async () => {
    const { session } = setup({ locale: 'fr' });
    session.setText('old', 'un\ndeux\n');
    session.setText('new', 'un\n2\ntrois\n');
    const region = results('Différences');
    expect(await within(region).findByText('1 ajout')).toBeInTheDocument();
    expect(within(region).getByText('0 retrait')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Modifié' })).toBeInTheDocument();
  });
});
