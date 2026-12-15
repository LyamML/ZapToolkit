import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { runRegex, type RunResult } from '../../engines/regex/RegexRunner';
import type { RegexRunBody } from '../../workers/regexProtocol';
import { RegexWorkerError } from '../../workers/RegexWorkerClient';
import { RegexSession, type RegexRunner, type RegexStart } from './RegexSession';
import { RegexTester } from './RegexTester';

class InlineRunner implements RegexRunner {
  fail: RegexWorkerError | undefined;

  run(body: RegexRunBody): Promise<RunResult> {
    if (this.fail !== undefined) return Promise.reject(this.fail);
    return Promise.resolve(runRegex(body));
  }
}

interface Setup {
  readonly locale?: Locale;
  readonly start?: Partial<RegexStart>;
}

function setup({ locale = 'en', start = {} }: Setup = {}) {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const runner = new InlineRunner();
  const session = new RegexSession(runner, { view: 'matches', panel: undefined, ...start });
  session.start();
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <RegexTester session={session} clipboard={{ writeText }} />
    </LocaleContext.Provider>,
  );
  return { ...view, user, session, runner, writeText };
}

const pattern = (): HTMLElement => screen.getByRole('textbox', { name: 'Regular expression' });
const text = (): HTMLElement => screen.getByRole('textbox', { name: 'Test text' });

async function typePattern(user: ReturnType<typeof userEvent.setup>, value: string) {
  await user.clear(pattern());
  // `{` and `[` start key names for user-event: they are typed doubled.
  await user.type(pattern(), value.replace(/[{[]/g, '$&$&'));
}

describe('RegexTester', () => {
  it('opens on an example: the matches lit in the text, and their groups in a table', async () => {
    const { container } = setup();
    expect(await screen.findByText('3 matches')).toBeInTheDocument();
    expect([...container.querySelectorAll('mark')].map((mark) => mark.textContent)).toEqual([
      '2024-05-17',
      '2025-01-09',
      '2025-12-31',
    ]);
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows).toHaveLength(4);
    expect(rows[1]).toHaveTextContent('10–20');
    expect(rows[1]).toHaveTextContent('Group 1 (year)2024');
  });

  it('finds the matches of a pattern as it is typed', async () => {
    const { user } = setup();
    await typePattern(user, '\\d+');
    await user.clear(text());
    await user.click(text());
    await user.paste('a1 b22 c333');
    expect(await screen.findByText('3 matches')).toBeInTheDocument();
    expect(screen.getByRole('table')).toHaveTextContent('333');
  });

  it('says what is wrong with a pattern, with the browser’s words', async () => {
    const { user } = setup();
    await typePattern(user, '(a');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A group opens with ( but never closes with ).',
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Unterminated group');
    expect(pattern()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('sets the flags, and offers g when it is missing', async () => {
    const { user, session } = setup();
    await screen.findByText('3 matches');
    await user.click(screen.getByRole('checkbox', { name: /global/ }));
    expect(session.getState().flags).toBe('');
    expect(await screen.findByText('1 match')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Find them all (g)' }));
    expect(await screen.findByText('3 matches')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /global/ })).toBeChecked();
  });

  it('says a pattern was stopped for taking too long', async () => {
    const { user, runner } = setup();
    await screen.findByText('3 matches');
    runner.fail = new RegexWorkerError({ code: 'timeout', limitMs: 2000 });
    await typePattern(user, '(a+)+$');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Stopped after 2 s: this pattern takes too long/,
    );
  });

  it('replaces with groups, and copies the result', async () => {
    const { user, writeText } = setup();
    await screen.findByText('3 matches');
    await user.click(screen.getByRole('tab', { name: 'Replace' }));
    expect(screen.getByLabelText('Text replaced', { selector: 'pre' })).toHaveTextContent(
      'Releases: 17/05/2024, 09/01/2025 and 31/12/2025.',
    );
    await user.click(screen.getByRole('button', { name: 'Copy · Text replaced' }));
    expect(writeText).toHaveBeenCalledWith('Releases: 17/05/2024, 09/01/2025 and 31/12/2025.');
  });

  it('splits the text, and lists one group of the matches', async () => {
    const { user } = setup({ start: { view: 'split' } });
    await screen.findByText('3 matches');
    // As String.split does, the groups go into the parts too: 4 pieces and 3 × 3 groups.
    expect(screen.getByText('13 parts')).toBeInTheDocument();
    expect(screen.getByText(/the captured groups go in too/)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'List' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Take' }), 'Group 1 (year)');
    await user.click(screen.getByRole('checkbox', { name: 'Without duplicates' }));
    expect(screen.getByLabelText('The list', { selector: 'pre' }).textContent).toBe('2024\n2025');
  });

  it('moves between the views with the arrow keys', async () => {
    const { user } = setup();
    await screen.findByText('3 matches');
    screen.getByRole('tab', { name: 'Matches' }).focus();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'List' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'List' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'Matches' })).toHaveFocus();
  });

  it('loads a pattern of the library', async () => {
    const { user } = setup({ start: { panel: 'library' } });
    await user.click(screen.getByRole('button', { name: /^IPv4 address/ }));
    expect(await screen.findByText('2 matches')).toBeInTheDocument();
    expect(pattern()).toHaveFocus();
    expect(screen.queryByRole('button', { name: /^IPv4 address/ })).not.toBeInTheDocument();
  });

  it('escapes a text and uses it as the pattern', async () => {
    const { user } = setup({ start: { panel: 'escape' } });
    await user.type(screen.getByRole('textbox', { name: 'Text to escape' }), '1+1');
    expect(screen.getByLabelText('Pattern', { selector: 'code' })).toHaveTextContent('1\\+1');
    await user.click(screen.getByRole('button', { name: 'Use as the pattern' }));
    expect(pattern()).toHaveValue('1\\+1');
  });

  it('explains the pattern, piece by piece', async () => {
    setup();
    const explanation = await screen.findByRole('region', { name: 'What the pattern means' });
    expect(explanation).toHaveTextContent('Group 1, named “year”: captures what it matches');
    expect(explanation).toHaveTextContent('A digit, 0 to 9');
    expect(explanation).toHaveTextContent('Repeats the item above: exactly 4 times');
    expect(explanation).toHaveTextContent('The character “-”');
  });

  it('speaks French', async () => {
    setup({ locale: 'fr' });
    expect(await screen.findByText('3 correspondances')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Expression régulière' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Ce que dit le motif' })).toHaveTextContent(
      'Un chiffre, de 0 à 9',
    );
  });

  it('clears everything but the flags', async () => {
    const { user } = setup();
    await screen.findByText('3 matches');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(pattern()).toHaveValue('');
    expect(text()).toHaveValue('');
    expect(pattern()).toHaveFocus();
    expect(screen.getByText('Type a pattern to see what it finds.')).toBeInTheDocument();
  });
});
