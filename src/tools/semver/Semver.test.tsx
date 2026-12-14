import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { Semver, type ClipboardAccess } from './Semver';
import { SemverSession, type SemverMode } from './SemverSession';

interface Setup {
  readonly locale?: Locale;
  readonly mode?: SemverMode;
  readonly clipboard?: ClipboardAccess | null;
}

function setup({ locale = 'en', mode = 'compare', clipboard }: Setup = {}) {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const writer = clipboard === null ? undefined : (clipboard ?? { writeText });
  const session = new SemverSession(mode);
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <Semver session={session} clipboard={writer} />
    </LocaleContext.Provider>,
  );
  return { ...view, user, session, writeText };
}

/** The versions of a list, in the order shown. */
const listed = (list: HTMLElement): (string | null)[] =>
  within(list)
    .getAllByRole('listitem')
    .map((item) => item.querySelector('code')?.textContent ?? null);

describe('Semver, comparing', () => {
  it('sorts the versions pasted, newest first on demand', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('textbox', { name: 'Versions' }));
    await user.paste('1.10.0\n1.2.0\n1.0.0-rc.1\nnope');
    const list = screen.getByRole('list', { name: 'Sorted' });
    expect(listed(list)).toEqual(['1.0.0-rc.1', '1.2.0', '1.10.0']);
    expect(screen.getByText('3 versions, the newest is 1.10.0.')).toBeInTheDocument();
    expect(screen.getByText('pre-release')).toBeInTheDocument();
    // What is not a version says why.
    expect(screen.getByText('nope')).toBeInTheDocument();
    expect(screen.getByText(/“nope” is not a number/)).toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Order' }), 'Newest first');
    expect(listed(screen.getByRole('list', { name: 'Sorted' }))).toEqual([
      '1.10.0',
      '1.2.0',
      '1.0.0-rc.1',
    ]);
  });

  it('copies the sorted list and says so', async () => {
    const { user, writeText } = setup();
    await user.click(screen.getByRole('textbox', { name: 'Versions' }));
    await user.paste('2.0.0 1.0.0');
    await user.click(screen.getByRole('button', { name: 'Copy the list · The sorted list' }));
    expect(writeText).toHaveBeenLastCalledWith('1.0.0\n2.0.0');
    expect(screen.getByText('The sorted list copied.')).toBeInTheDocument();
  });

  it('loads an example, and clears it', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Try an example' }));
    expect(screen.getByRole('textbox', { name: 'Versions' })).not.toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByRole('textbox', { name: 'Versions' })).toHaveValue('');
    expect(screen.getByText('No version to sort yet.')).toBeInTheDocument();
  });
});

describe('Semver, reading a version', () => {
  it('shows the parts and the next versions, to copy', async () => {
    const { user, writeText } = setup({ mode: 'parse' });
    await user.type(screen.getByRole('textbox', { name: 'Version' }), '1.4.2-beta.3+build.7');
    const parts = screen.getByRole('region', { name: 'Its parts' });
    expect(within(parts).getByText('beta')).toBeInTheDocument();
    expect(within(parts).getByText('build')).toBeInTheDocument();
    expect(screen.getByLabelText('Major', { selector: 'code' })).toHaveTextContent('2.0.0');
    expect(screen.getByLabelText('Patch', { selector: 'code' })).toHaveTextContent('1.4.2');
    expect(screen.getByLabelText('Pre-release', { selector: 'code' })).toHaveTextContent(
      '1.4.2-beta.4',
    );
    await user.click(screen.getByRole('button', { name: 'Copy · 1.5.0' }));
    expect(writeText).toHaveBeenLastCalledWith('1.5.0');
    await user.type(screen.getByRole('textbox', { name: 'Pre-release name' }), 'rc');
    expect(screen.getByLabelText('Pre-release', { selector: 'code' })).toHaveTextContent(
      '1.4.2-rc.0',
    );
  });

  it('says why a version is wrong, and offers the fix for a leading v', async () => {
    const { user } = setup({ mode: 'parse' });
    const field = screen.getByRole('textbox', { name: 'Version' });
    await user.type(field, '1.2');
    expect(await screen.findByRole('alert')).toHaveTextContent('The patch number is missing');
    expect(field).toBeInvalid();
    await user.clear(field);
    await user.type(field, 'v1.2.3');
    expect(await screen.findByRole('alert')).toHaveTextContent('Write it 1.2.3.');
    await user.click(screen.getByRole('button', { name: 'Use it' }));
    expect(field).toHaveValue('1.2.3');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('warns about a pre-release name it cannot use', async () => {
    const { user } = setup({ mode: 'parse' });
    await user.type(screen.getByRole('textbox', { name: 'Version' }), '1.2.3');
    await user.type(screen.getByRole('textbox', { name: 'Pre-release name' }), 'a_b');
    expect(screen.getByText(/ignored\.$/)).toBeInTheDocument();
  });
});

describe('Semver, testing a range', () => {
  it('writes the range in plain comparators and in words', async () => {
    const { user } = setup({ mode: 'range' });
    await user.type(screen.getByRole('textbox', { name: 'Range' }), '^1.2.3');
    const plain = screen.getByRole('region', { name: 'In plain words' });
    expect(within(plain).getAllByText('>=1.2.3 <2.0.0').length).toBeGreaterThan(0);
    expect(within(plain).getByText('Versions at least 1.2.3 and below 2.0.0.')).toBeInTheDocument();
    expect(within(plain).getByText(/Compatible updates/)).toBeInTheDocument();
  });

  it('numbers the alternatives of a range with ||', async () => {
    const { user } = setup({ mode: 'range' });
    await user.type(screen.getByRole('textbox', { name: 'Range' }), '~1.2.3 || 3.x');
    expect(screen.getByText('Either')).toBeInTheDocument();
    expect(screen.getByText('Or')).toBeInTheDocument();
  });

  it('tests the pasted versions and picks the highest', async () => {
    const { user, writeText } = setup({ mode: 'range' });
    await user.type(screen.getByRole('textbox', { name: 'Range' }), '^1.2.3');
    await user.click(screen.getByRole('textbox', { name: 'Versions to test' }));
    await user.paste('1.2.2\n1.4.0\n1.9.9\n2.0.0\n1.10.0-beta.1\nnope');
    const results = screen.getByRole('region', { name: 'Results' });
    expect(
      within(results).getByText(/2 of 6 versions are allowed\. The highest allowed is 1\.9\.9\./),
    ).toBeInTheDocument();
    const rows = within(results).getAllByRole('listitem');
    expect(rows.map((row) => row.className)).toEqual([
      'is-refused',
      'is-allowed',
      'is-allowed',
      'is-refused',
      'is-refused',
      'is-invalid',
    ]);
    await user.click(
      screen.getByRole('button', { name: 'Copy the highest · The highest version' }),
    );
    expect(writeText).toHaveBeenLastCalledWith('1.9.9');

    await user.click(screen.getByRole('checkbox', { name: /Include pre-releases/ }));
    expect(screen.getByText(/The highest allowed is 1\.10\.0-beta\.1\./)).toBeInTheDocument();
  });

  it('points at the term that is wrong', async () => {
    const { user } = setup({ mode: 'range' });
    const field = screen.getByRole('textbox', { name: 'Range' });
    await user.type(field, '^1.2.3 || banana');
    expect(await screen.findByRole('alert')).toHaveTextContent('“banana” is not a version');
    expect(field).toBeInvalid();
  });
});

describe('Semver, the page', () => {
  it('switches the mode, keeps what was typed, and the address follows', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('textbox', { name: 'Versions' }));
    await user.paste('1.0.0 2.0.0');
    await user.click(screen.getByRole('radio', { name: 'Test a range' }));
    expect(window.location.pathname).toBe('/developer/semver/range');
    await user.click(screen.getByRole('radio', { name: 'Read and bump' }));
    expect(window.location.pathname).toBe('/developer/semver/parse');
    await user.click(screen.getByRole('radio', { name: 'Compare' }));
    expect(window.location.pathname).toBe('/developer/semver');
    expect(screen.getByRole('textbox', { name: 'Versions' })).toHaveValue('1.0.0 2.0.0');
  });

  it('works without a clipboard', async () => {
    const { user } = setup({ mode: 'parse', clipboard: null });
    await user.type(screen.getByRole('textbox', { name: 'Version' }), '1.2.3');
    await user.click(screen.getByRole('button', { name: 'Copy · 2.0.0' }));
    expect(screen.queryByText('Copied')).not.toBeInTheDocument();
  });

  it('speaks French', async () => {
    const { user } = setup({ locale: 'fr', mode: 'range' });
    await user.type(screen.getByRole('textbox', { name: 'Plage' }), '^1.2.3');
    expect(
      screen.getByText('Les versions d’au moins 1.2.3 et en dessous de 2.0.0.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Lire et incrémenter' }));
    await user.type(screen.getByRole('textbox', { name: 'Version' }), '1.2');
    expect(await screen.findByRole('alert')).toHaveTextContent('Il manque le correctif');
  });
});
