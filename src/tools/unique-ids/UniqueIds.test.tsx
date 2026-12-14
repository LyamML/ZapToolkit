import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { CryptoRandomSource } from '../../engines/random/CryptoRandomSource';
import { uniqueIds } from './definition';
import { texts } from './texts';
import { UniqueIds, type ClipboardWriter } from './UniqueIds';
import { UniqueIdsSession, type IdKind } from './UniqueIdsSession';

const NOW = Date.UTC(2026, 11, 14, 9, 30);

function aliasFor(preset: IdKind) {
  const alias = uniqueIds.aliases.find((candidate) => candidate.preset === preset);
  if (alias === undefined) throw new Error(`No alias for ${preset}`);
  return alias;
}

interface Setup {
  readonly preset?: IdKind;
  readonly locale?: Locale;
  readonly clipboard?: ClipboardWriter | null;
}

function setup({ preset = 'uuid-v4', locale = 'en', clipboard }: Setup = {}) {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const writer = clipboard === null ? undefined : (clipboard ?? { writeText });
  const save = vi.fn<(bytes: Uint8Array, name: string, type: string) => void>();
  const session = new UniqueIdsSession(
    { createSource: () => CryptoRandomSource.fromGlobal(), now: () => NOW },
    preset,
  );
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <UniqueIds alias={aliasFor(preset)} session={session} clipboard={writer} save={save} />
    </LocaleContext.Provider>,
  );
  return { ...view, user, session, writeText, save };
}

function shown(): string {
  return screen.getByRole('status', { name: /ID drawn|Identifiant tiré/u }).textContent;
}

function live(): HTMLElement {
  const region = screen
    .getAllByRole('status')
    .find((candidate) => candidate.classList.contains('visually-hidden'));
  if (region === undefined) throw new Error('no live region');
  return region;
}

describe('UniqueIds', () => {
  it('shows a UUID v4 on arrival, with its random bits', () => {
    setup();
    expect(shown()).toMatch(/^[0-9a-f-]{36}$/);
    expect(screen.getByText('122 random bits')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'UUID v4' })).toBeChecked();
  });

  it('draws a new one with New and with Ctrl Enter, and says so', async () => {
    const { user } = setup();
    const before = shown();
    await user.click(screen.getByRole('button', { name: 'New' }));
    expect(shown()).not.toBe(before);
    expect(live()).toHaveTextContent('New ID.');
    const second = shown();
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(shown()).not.toBe(second);
  });

  it('copies the ID and says it is copied', async () => {
    const { user, writeText } = setup();
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledWith(shown());
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
    expect(live()).toHaveTextContent('Copied to the clipboard.');
  });

  it('offers the text to copy by hand when the clipboard refuses', async () => {
    const { user } = setup({ clipboard: { writeText: () => Promise.reject(new Error('no')) } });
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Copy failed');
    const field = screen.getByRole('textbox', { name: 'IDs to copy' });
    expect(field).toHaveValue(shown());
    expect(field).toHaveFocus();
  });

  it('shows the time inside a UUID v7', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('radio', { name: 'UUID v7' }));
    expect(shown()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
    expect(screen.getByText(/^Time inside: .*2026/u)).toBeInTheDocument();
    expect(screen.getByText(/in the same millisecond/u)).toBeInTheDocument();
  });

  it('writes UUIDs in capitals and braces', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('checkbox', { name: 'Capitals' }));
    await user.click(screen.getByRole('checkbox', { name: 'Braces { }' }));
    expect(shown()).toMatch(/^\{[0-9A-F-]{36}\}$/);
  });

  it('lists a batch, copies all of it, one per line, and saves it as text', async () => {
    const { user, writeText, save, session } = setup({ preset: 'ulid' });
    const count = screen.getByRole('spinbutton', { name: 'How many' });
    await user.clear(count);
    await user.type(count, '5');
    const list = screen.getByRole('region', { name: 'The next 4' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    const { result } = session.getState();
    if (result.status !== 'ready') throw new Error(result.status);
    await user.click(within(list).getByRole('button', { name: 'Copy all (5)' }));
    expect(writeText).toHaveBeenLastCalledWith(result.values.join('\n'));
    await user.click(within(list).getByRole('button', { name: 'Copy number 3' }));
    expect(writeText).toHaveBeenLastCalledWith(result.values[2]);
    await user.click(within(list).getByRole('button', { name: 'Save .txt' }));
    const [bytes, name, type] = save.mock.calls[0] ?? [];
    expect(new TextDecoder().decode(bytes)).toBe(`${result.values.join('\n')}\n`);
    expect([name, type]).toEqual(['unique-ids.txt', 'text/plain']);
  });

  it('brings a count out of bounds back within them when the field is left', async () => {
    const { user } = setup();
    const count = screen.getByRole('spinbutton', { name: 'How many' });
    await user.clear(count);
    await user.type(count, '0');
    await user.tab();
    expect(count).toHaveValue(1);
    expect(screen.getByText('Between 1 and 1000.')).toBeInTheDocument();
  });

  it('sets the length and the characters of a Nano ID, and refuses one character', async () => {
    const { user } = setup({ preset: 'nanoid' });
    expect(shown()).toMatch(/^[\w-]{21}$/);
    expect(screen.getByText('126 random bits')).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Characters' }), 'hex');
    expect(shown()).toMatch(/^[0-9a-f]{21}$/);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Characters' }), 'custom');
    const field = screen.getByRole('textbox', { name: 'Characters used' });
    await user.type(field, 'aaa');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(texts.en.alphabetTooSmall)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled();
    await user.type(field, 'b');
    expect(shown()).toMatch(/^[ab]{21}$/);
    expect(field).toHaveAttribute('aria-invalid', 'false');
  });

  it('speaks French', async () => {
    const { user } = setup({ locale: 'fr', preset: 'nanoid' });
    expect(screen.getByRole('heading', { name: 'Identifiants uniques' })).toBeInTheDocument();
    expect(screen.getByText('126 bits aléatoires')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Nouveau' }));
    expect(live()).toHaveTextContent('Nouvel identifiant.');
  });

  it('lets the "Copied" label go after two seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { user } = setup();
      await user.click(screen.getByRole('button', { name: 'Copy' }));
      expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(2100);
      });
      expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
