import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { CryptoRandomSource } from '../../engines/random/CryptoRandomSource';
import { RandomError } from '../../engines/random/RandomError';
import { WordList, type WordLanguage } from '../../engines/random/WordList';
import { passwords } from './definition';
import { Passwords, type ClipboardWriter } from './Passwords';
import { PasswordsSession, type PasswordsDeps } from './PasswordsSession';

const LISTS: Readonly<Record<WordLanguage, WordList>> = {
  en: new WordList('en', ['apple', 'brick', 'cloud', 'drum', 'eagle', 'flute', 'grape', 'house']),
  fr: new WordList('fr', ['arbre', 'bougie', 'canard', 'dalle', 'ecole', 'fusee', 'gare', 'hibou']),
};

function aliasFor(preset: string) {
  const alias = passwords.aliases.find((candidate) => candidate.preset === preset);
  if (alias === undefined) throw new Error(`No alias for ${preset}`);
  return alias;
}

interface Setup {
  readonly preset?: 'password' | 'passphrase' | 'pin';
  readonly locale?: Locale;
  readonly clipboard?: ClipboardWriter | null;
  readonly deps?: Partial<PasswordsDeps>;
}

function setup({ preset = 'password', locale = 'en', clipboard, deps = {} }: Setup = {}) {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const writer = clipboard === null ? undefined : (clipboard ?? { writeText });
  const session = new PasswordsSession(
    {
      createSource: () => CryptoRandomSource.fromGlobal(),
      loadWordList: (language) => Promise.resolve(LISTS[language]),
      ...deps,
    },
    preset,
    locale,
  );
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <Passwords alias={aliasFor(preset)} session={session} clipboard={writer} />
    </LocaleContext.Provider>,
  );
  const update = (next: { preset?: string; locale?: Locale }) => {
    view.rerender(
      <LocaleContext.Provider value={next.locale ?? locale}>
        <Passwords alias={aliasFor(next.preset ?? preset)} session={session} clipboard={writer} />
      </LocaleContext.Provider>,
    );
  };
  return { ...view, user, session, writeText, update };
}

/** The value drawn, as text: what the result card shows. */
function shownValue(name: RegExp | string = /drawn/u): string {
  return screen.getByRole('status', { name }).textContent;
}

function firstValue(session: PasswordsSession): string {
  const { result } = session.getState();
  if (result.status !== 'ready') throw new Error(result.status);
  return result.values[0] ?? '';
}

function status(): HTMLElement {
  const regions = screen.getAllByRole('status');
  const live = regions.find((region) => region.classList.contains('visually-hidden'));
  if (live === undefined) throw new Error('no live region');
  return live;
}

describe('Passwords', () => {
  it('shows a password on arrival, its strength in words and bits', () => {
    const { session } = setup();
    expect(shownValue('Password drawn')).toBe(firstValue(session));
    const meter = screen.getByRole('meter', { name: 'Strength' });
    expect(meter).toHaveAttribute('aria-valuetext', 'Very strong, 102 bits');
    expect(screen.getByText('Very strong')).toBeInTheDocument();
  });

  it('never rounds the bits up past the step they are judged on (review)', async () => {
    const { user } = setup();
    for (const name of ['Uppercase', 'Digits', 'Symbols']) {
      await user.click(screen.getByRole('checkbox', { name: new RegExp(`^${name}`, 'u') }));
    }
    fireEvent.change(screen.getByRole('slider', { name: 'Length' }), { target: { value: '18' } });
    // 18 lowercase letters: 84.6 bits, below the step of 85.
    expect(screen.getByRole('meter', { name: 'Strength' })).toHaveAttribute(
      'aria-valuetext',
      'Fair, 84 bits',
    );
    expect(screen.getByText('84 bits')).toBeInTheDocument();
    expect(status()).toHaveTextContent('New password. Fair, 84 bits.');
  });

  it('opens on the mode its address names', () => {
    const { session } = setup({ preset: 'pin' });
    expect(screen.getByRole('radio', { name: 'PIN' })).toBeChecked();
    expect(firstValue(session)).toMatch(/^\d{6}$/u);
    expect(shownValue('PIN drawn')).toBe(firstValue(session).replace(/(\d{3})(\d{3})/u, '$1$2'));
    expect(screen.getByText('999,980 possible codes')).toBeInTheDocument();
  });

  it('draws again on New and on Ctrl Enter, and announces it without the value (A7)', async () => {
    const { user, session } = setup();
    const before = firstValue(session);
    await user.click(screen.getByRole('button', { name: 'New' }));
    const after = firstValue(session);
    expect(after).not.toBe(before);
    expect(status()).toHaveTextContent('New password. Very strong, 102 bits.');
    expect(status().textContent).not.toContain(after);

    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(firstValue(session)).not.toBe(after);
    expect(screen.queryByText(before)).not.toBeInTheDocument();
  });

  it('copies the value, says Copied for 2 seconds, and never announces the value', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { user, session, writeText } = setup();
      await user.click(screen.getByRole('button', { name: 'Copy' }));
      expect(writeText).toHaveBeenCalledWith(firstValue(session));
      expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
      expect(status()).toHaveTextContent('Copied to the clipboard.');
      act(() => {
        vi.advanceTimersByTime(2100);
      });
      expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('offers the value selected when the clipboard refuses (E2)', async () => {
    const { user, session } = setup({
      clipboard: { writeText: () => Promise.reject(new Error('denied')) },
    });
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Copy failed.');
    const field = screen.getByRole('textbox', { name: 'Value to copy' });
    expect(field).toHaveValue(firstValue(session));
    expect(field).toHaveFocus();
  });

  it('offers the value to copy by hand when there is no clipboard at all', async () => {
    const { user } = setup({ clipboard: null });
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(screen.getByRole('textbox', { name: 'Value to copy' })).toBeInTheDocument();
  });

  it('hides and shows the value (A5)', async () => {
    const { user, session } = setup();
    await user.click(screen.getByRole('button', { name: 'Hide' }));
    expect(screen.getByRole('status', { name: 'Hidden value' }).textContent).toBe('•'.repeat(12));
    expect(screen.queryByText(firstValue(session))).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show' }));
    expect(shownValue('Password drawn')).toBe(firstValue(session));
  });

  it('changes the length from the field and the slider (A1)', async () => {
    const { user, session } = setup();
    const field = screen.getByRole('spinbutton', { name: 'Length' });
    await user.clear(field);
    await user.type(field, '24');
    expect(firstValue(session)).toHaveLength(24);
    fireEvent.change(screen.getByRole('slider', { name: 'Length' }), { target: { value: '40' } });
    expect(firstValue(session)).toHaveLength(40);
    expect(field).toHaveValue(40);
  });

  it('brings a length out of bounds back within them when the field is left (E5)', async () => {
    const { user, session } = setup();
    const field = screen.getByRole('spinbutton', { name: 'Length' });
    fireEvent.change(field, { target: { value: '500' } });
    expect(firstValue(session)).toHaveLength(16);
    fireEvent.blur(field);
    expect(field).toHaveValue(128);
    expect(firstValue(session)).toHaveLength(128);
    expect(screen.getByText('Between 4 and 128.')).toBeInTheDocument();

    await user.clear(field);
    await user.tab();
    expect(field).toHaveValue(128);
  });

  it('keeps one kind of character at least', async () => {
    const { user } = setup();
    for (const name of ['Uppercase', 'Digits', 'Symbols']) {
      await user.click(screen.getByRole('checkbox', { name: new RegExp(`^${name}`, 'u') }));
    }
    expect(screen.getByRole('checkbox', { name: /^Lowercase/u })).toBeDisabled();
    expect(screen.getByText('At least one kind of character is needed.')).toBeInTheDocument();
  });

  it('says what to do when no symbol is left (E3), with the panel open', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'More settings' }));
    await user.clear(screen.getByRole('textbox', { name: 'Symbols used' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'No symbol left. Add some or uncheck Symbols.',
    );
    expect(screen.getByRole('textbox', { name: 'Symbols used' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled();

    await user.click(screen.getByRole('checkbox', { name: /^Symbols/u }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('points at the exclusions when they leave no digit', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'More settings' }));
    await user.type(screen.getByRole('textbox', { name: 'Never use' }), '0123456789');
    expect(screen.getByRole('alert')).toHaveTextContent('No digit left.');
  });

  it('draws several values and copies them one by one or all together (A4)', async () => {
    const { user, session, writeText } = setup();
    const count = screen.getByRole('spinbutton', { name: 'How many' });
    await user.clear(count);
    await user.type(count, '5');
    const { result } = session.getState();
    if (result.status !== 'ready') throw new Error(result.status);
    expect(screen.getByRole('heading', { name: 'The next 4' })).toBeInTheDocument();
    const list = within(screen.getByRole('region', { name: 'The next 4' })).getByRole('list');
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);

    await user.click(screen.getByRole('button', { name: 'Copy number 3' }));
    expect(writeText).toHaveBeenLastCalledWith(result.values[2]);
    expect(status()).toHaveTextContent('Number 3 copied.');

    await user.click(screen.getByRole('button', { name: 'Copy all (5)' }));
    expect(writeText).toHaveBeenLastCalledWith(result.values.join('\n'));
    expect(status()).toHaveTextContent('All copied, one per line.');
  });

  it('switches mode, keeps each mode’s settings, and changes only the address (A6)', async () => {
    window.history.replaceState(null, '', '/files-and-security/passwords');
    const { user, session } = setup();
    await user.clear(screen.getByRole('spinbutton', { name: 'Length' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Length' }), '30');

    await user.click(screen.getByRole('radio', { name: 'PIN' }));
    expect(window.location.pathname).toBe('/files-and-security/passwords/pin');
    expect(window.location.search).toBe('');
    expect(firstValue(session)).toMatch(/^\d{6}$/u);

    await user.click(screen.getByRole('radio', { name: 'Password' }));
    expect(window.location.pathname).toBe('/files-and-security/passwords');
    expect(firstValue(session)).toHaveLength(30);
  });

  it('follows an alias given by the page', () => {
    const { update, session } = setup();
    update({ preset: 'passphrase' });
    expect(session.getState().mode).toBe('passphrase');
  });

  describe('passphrase (A2, A8)', () => {
    it('lists English first, whatever the language of the site', async () => {
      setup({ preset: 'passphrase', locale: 'fr' });
      await screen.findByRole('status', { name: 'Phrase de passe tirée' });
      const select = screen.getByRole('combobox', { name: 'Langue des mots' });
      expect(
        within(select)
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).toEqual(['English', 'Français']);
      expect(select).toHaveValue('fr');
      expect(screen.getByText('7 776 mots français, 12,9 bits par mot.')).toBeInTheDocument();
    });

    it('draws words of the language chosen, with the separator chosen', async () => {
      const { user, session } = setup({ preset: 'passphrase' });
      await screen.findByRole('status', { name: 'Passphrase drawn' });
      await user.selectOptions(screen.getByRole('combobox', { name: 'Word language' }), 'fr');
      await screen.findByText('7,776 French words, 12.9 bits per word.');
      await user.click(screen.getByRole('radio', { name: /Dot/u }));
      const words = firstValue(session).split('.');
      expect(words).toHaveLength(7);
      expect(LISTS.fr.words).toContain(words[0]?.toLowerCase());
      expect(shownValue('Passphrase drawn')).toBe(firstValue(session));
    });

    it('adds a digit and drops the capitals when asked', async () => {
      const { user, session } = setup({ preset: 'passphrase' });
      await screen.findByRole('status', { name: 'Passphrase drawn' });
      await user.click(screen.getByRole('checkbox', { name: 'Capital letter on each word' }));
      await user.click(screen.getByRole('checkbox', { name: 'Add a digit' }));
      expect(firstValue(session)).toMatch(/^[a-z0-9-]+$/u);
      expect(firstValue(session)).toMatch(/\d/u);
    });

    it('follows the site language until a language is picked', async () => {
      const { update, session, user } = setup({ preset: 'passphrase' });
      await screen.findByRole('status', { name: 'Passphrase drawn' });
      update({ locale: 'fr' });
      expect(session.getState().passphrase.language).toBe('fr');
      await user.selectOptions(screen.getByRole('combobox', { name: 'Langue des mots' }), 'en');
      update({ locale: 'en' });
      update({ locale: 'fr' });
      expect(session.getState().passphrase.language).toBe('en');
    });

    it('says the list is loading, then that it failed, and tries again (E4)', async () => {
      let fail = true;
      const { user } = setup({
        preset: 'passphrase',
        deps: {
          loadWordList: (language) =>
            fail ? Promise.reject(new Error('offline')) : Promise.resolve(LISTS[language]),
        },
      });
      expect(screen.getByText('Loading the word list…')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled();
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The word list could not be loaded.',
      );
      fail = false;
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await screen.findByRole('status', { name: 'Passphrase drawn' })).toBeInTheDocument();
    });
  });

  describe('PIN (A3)', () => {
    it('shows the easy codes left out for the length chosen', async () => {
      const { user } = setup({ preset: 'pin' });
      expect(screen.getByText('No 000000, 123456 or 987654.')).toBeInTheDocument();
      fireEvent.change(screen.getByRole('slider', { name: 'Digits' }), { target: { value: '4' } });
      expect(screen.getByText('No 0000, 1234 or 9876.')).toBeInTheDocument();
      fireEvent.change(screen.getByRole('slider', { name: 'Digits' }), { target: { value: '11' } });
      expect(screen.getByText('No 00000000000.')).toBeInTheDocument();
      await user.click(screen.getByRole('checkbox', { name: 'Avoid easy codes' }));
      expect(screen.getByRole('checkbox', { name: 'Avoid easy codes' })).not.toBeChecked();
    });

    it('splits a long PIN in groups on screen only', () => {
      const { session } = setup({ preset: 'pin' });
      fireEvent.change(screen.getByRole('slider', { name: 'Digits' }), { target: { value: '12' } });
      expect(shownValue('PIN drawn')).toBe(firstValue(session));
      expect(document.querySelectorAll('.pw-gap')).toHaveLength(2);
    });
  });

  describe('review fixes', () => {
    it('shows a fixed number of dots, whatever the length (5)', async () => {
      const { user } = setup();
      await user.click(screen.getByRole('button', { name: 'Hide' }));
      const short = screen.getByRole('status', { name: 'Hidden value' }).textContent;
      fireEvent.change(screen.getByRole('slider', { name: 'Length' }), {
        target: { value: '60' },
      });
      expect(screen.getByRole('status', { name: 'Hidden value' }).textContent).toBe(short);
    });

    it('hides the value in the copy-by-hand field too (4)', async () => {
      const { user, session } = setup({ clipboard: null });
      await user.click(screen.getByRole('button', { name: 'Hide' }));
      await user.click(screen.getByRole('button', { name: 'Copy' }));
      const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Value to copy' });
      expect(field).not.toHaveValue(firstValue(session));
      expect(field.value).toMatch(/^•+$/u);
      await user.click(screen.getByRole('button', { name: 'Show' }));
      expect(screen.getByRole('textbox', { name: 'Value to copy' })).toHaveValue(
        firstValue(session),
      );
    });

    it('hides all the values of Copy all in the field too (4)', async () => {
      const { user } = setup({ clipboard: null });
      fireEvent.change(screen.getByRole('spinbutton', { name: 'How many' }), {
        target: { value: '3' },
      });
      await user.click(screen.getByRole('button', { name: 'Hide' }));
      await user.click(screen.getByRole('button', { name: 'Copy all (3)' }));
      expect(
        screen.getByRole<HTMLInputElement>('textbox', { name: 'Value to copy' }).value,
      ).toMatch(/^•+$/u);
    });

    it('announces a second identical draw and a second copy (6)', async () => {
      const { user } = setup();
      await user.click(screen.getByRole('button', { name: 'New' }));
      const first = status().textContent;
      await user.click(screen.getByRole('button', { name: 'New' }));
      expect(status().textContent).not.toBe(first);
      expect(status().textContent.trim()).toBe(first.trim());

      await user.click(screen.getByRole('button', { name: 'Copy' }));
      const copied = status().textContent;
      await user.click(screen.getByRole('button', { name: 'Copied' }));
      expect(status().textContent).not.toBe(copied);
      expect(status().textContent.trim()).toBe(copied.trim());
    });

    it('keeps the focus on the page after Ctrl Enter from the copy field (7)', async () => {
      const { user } = setup({ clipboard: null });
      await user.click(screen.getByRole('button', { name: 'Copy' }));
      expect(screen.getByRole('textbox', { name: 'Value to copy' })).toHaveFocus();
      await user.keyboard('{Control>}{Enter}{/Control}');
      expect(screen.queryByRole('textbox', { name: 'Value to copy' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'New' })).toHaveFocus();
    });

    it('does not draw behind a modal window (8)', async () => {
      const { user, session } = setup();
      const before = firstValue(session);
      const dialog = document.createElement('dialog');
      document.body.append(dialog);
      dialog.setAttribute('open', '');
      dialog.setAttribute('aria-modal', 'true');
      try {
        await user.keyboard('{Control>}{Enter}{/Control}');
        expect(firstValue(session)).toBe(before);
      } finally {
        dialog.remove();
      }
    });

    it('says why More settings cannot fold while a setting in it is wrong (9)', async () => {
      const { user } = setup();
      const more = screen.getByRole('button', { name: 'More settings' });
      await user.click(more);
      await user.clear(screen.getByRole('textbox', { name: 'Symbols used' }));
      expect(more).toBeDisabled();
      expect(more).toHaveAccessibleDescription('No symbol left. Add some or uncheck Symbols.');
      await user.type(screen.getByRole('textbox', { name: 'Symbols used' }), '!');
      expect(more).toBeEnabled();
      await user.click(more);
      expect(more).toHaveAttribute('aria-expanded', 'false');
    });

    it('reads out the hints that change (14)', async () => {
      const { user } = setup();
      for (const name of ['Uppercase', 'Digits', 'Symbols']) {
        await user.click(screen.getByRole('checkbox', { name: new RegExp(`^${name}`, 'u') }));
      }
      expect(screen.getByText('At least one kind of character is needed.')).toHaveAttribute(
        'role',
        'status',
      );
      const field = screen.getByRole('spinbutton', { name: 'Length' });
      fireEvent.change(field, { target: { value: '500' } });
      fireEvent.blur(field);
      expect(screen.getByText('Between 4 and 128.')).toHaveAttribute('role', 'status');
    });

    it('names the value once, not its card too (16)', () => {
      setup();
      expect(screen.getAllByRole('status', { name: 'Password drawn' })).toHaveLength(1);
      expect(screen.queryByRole('region', { name: 'Password drawn' })).not.toBeInTheDocument();
    });
  });

  it('explains the bits on demand', async () => {
    const { user } = setup();
    const info = screen.getByRole('button', { name: 'What do the bits mean?' });
    expect(info).toHaveAttribute('aria-expanded', 'false');
    await user.click(info);
    expect(info).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/Steps of the ANSSI guide: 65, 85 and 100 bits/u)).toBeVisible();
  });

  it('says so when the browser has no secure randomness (E1)', () => {
    setup({
      deps: {
        createSource: () => {
          throw new RandomError('no-crypto', 'none');
        },
      },
    });
    expect(screen.getByRole('alert')).toHaveTextContent('cannot draw random numbers safely');
    expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled();
  });

  it('speaks French', () => {
    setup({ locale: 'fr' });
    expect(screen.getByRole('heading', { name: 'Mots de passe' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nouveau' })).toHaveAttribute(
      'aria-keyshortcuts',
      'Control+Enter',
    );
    expect(screen.getByRole('button', { name: 'Copier' })).toBeInTheDocument();
  });
});
