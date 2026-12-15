import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { numberBases } from './definition';
import { NumberBases, type ClipboardWriter } from './NumberBases';
import { NumberBasesSession, type NumberBasesPreset } from './NumberBasesSession';

function aliasFor(preset: NumberBasesPreset) {
  const alias = numberBases.aliases.find((candidate) => candidate.preset === preset);
  if (alias === undefined) throw new Error(`No alias for ${preset}`);
  return alias;
}

interface Setup {
  readonly preset?: NumberBasesPreset;
  readonly locale?: Locale;
  readonly clipboard?: ClipboardWriter | null;
}

function setup({ preset = 'dec', locale = 'en', clipboard }: Setup = {}) {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const writer = clipboard === null ? undefined : (clipboard ?? { writeText });
  const session = new NumberBasesSession(preset);
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <NumberBases alias={aliasFor(preset)} session={session} clipboard={writer} />
    </LocaleContext.Provider>,
  );
  return { ...view, user, session, writeText };
}

const field = (name: string): HTMLInputElement => screen.getByRole('textbox', { name });

function live(): HTMLElement {
  const region = screen
    .getAllByRole('status')
    .find((candidate) => candidate.classList.contains('visually-hidden'));
  if (region === undefined) throw new Error('no live region');
  return region;
}

/** The bits shown, most significant first, as a string of 0 and 1. */
function bits(): string {
  const group = screen.getByRole('group', { name: 'Bits of the number' });
  return within(group)
    .getAllByRole('button')
    .map((button) => (button.getAttribute('aria-pressed') === 'true' ? '1' : '0'))
    .join('');
}

describe('NumberBases', () => {
  it('starts with five empty fields, in decimal first', () => {
    setup();
    const names = screen.getAllByRole('textbox').map((input) => input.getAttribute('id'));
    expect(names).toHaveLength(5);
    expect(
      screen.getAllByRole('textbox').map((input) => (input as HTMLInputElement).value),
    ).toEqual(['', '', '', '', '']);
    expect(screen.getByRole('heading', { name: 'Number bases' })).toBeInTheDocument();
    expect(bits()).toBe('00000000');
  });

  it('writes the number in every other field as one is typed in', async () => {
    const { user } = setup();
    await user.type(field('Decimal'), '255');
    expect(field('Hexadecimal')).toHaveValue('FF');
    expect(field('Binary')).toHaveValue('11111111');
    expect(field('Octal')).toHaveValue('377');
    expect(field('Base 36')).toHaveValue('73');
    expect(field('Decimal')).toHaveValue('255');
    expect(screen.getByText('Size: 8 bits, 1 byte')).toBeInTheDocument();
  });

  it('keeps what is typed as typed, until the field is left', async () => {
    const { user } = setup();
    await user.type(field('Hexadecimal'), '0xdead_beef');
    expect(field('Hexadecimal')).toHaveValue('0xdead_beef');
    expect(field('Decimal')).toHaveValue('3735928559');
    await user.tab();
    expect(field('Hexadecimal')).toHaveValue('DEADBEEF');
  });

  it('reads a negative number, and writes it with its minus', async () => {
    const { user } = setup();
    await user.type(field('Decimal'), '-255');
    expect(field('Hexadecimal')).toHaveValue('-FF');
  });

  it('names the wrong digit and where it stands, and leaves the others on the last good number', async () => {
    const { user } = setup();
    await user.type(field('Binary'), '10102');
    expect(screen.getByRole('alert')).toHaveTextContent(
      '“2” is not a digit in binary (position 5).',
    );
    expect(field('Binary')).toBeInvalid();
    expect(field('Decimal')).toHaveValue('10');
    await user.type(field('Binary'), '{Backspace}');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(field('Binary')).toBeValid();
  });

  it('refuses a fraction, and says it is whole numbers only', async () => {
    const { user } = setup();
    await user.type(field('Decimal'), '3.14');
    expect(screen.getByRole('alert')).toHaveTextContent('Whole numbers only');
  });

  it('refuses a sign with no digit', async () => {
    const { user } = setup();
    await user.type(field('Hexadecimal'), '-0x');
    expect(screen.getByRole('alert')).toHaveTextContent('Type at least one digit.');
  });

  it('reads the number again in the base picked for the last field', async () => {
    const { user } = setup();
    await user.type(field('Decimal'), '64');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Other base' }), '3');
    expect(field('Base 3')).toHaveValue('2101');
    await user.clear(field('Base 3'));
    await user.type(field('Base 3'), '2102');
    expect(field('Decimal')).toHaveValue('65');
  });

  it('empties every field when one is emptied, and with Clear', async () => {
    const { user } = setup();
    await user.type(field('Decimal'), '42');
    await user.clear(field('Decimal'));
    expect(field('Hexadecimal')).toHaveValue('');
    await user.type(field('Decimal'), '42');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(field('Decimal')).toHaveValue('');
    expect(live()).toHaveTextContent('Cleared.');
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();
  });

  it('groups the digits, adds the prefixes, and writes lowercase, as asked', async () => {
    const { user } = setup();
    await user.type(field('Decimal'), '3735928559');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Groups of digits' }), 'bytes');
    await user.click(screen.getByRole('checkbox', { name: 'Prefixes 0b 0o 0x' }));
    await user.click(screen.getByRole('checkbox', { name: 'Capital letters' }));
    expect(field('Hexadecimal')).toHaveValue('0xde ad be ef');
    expect(field('Decimal')).toHaveValue('3 735 928 559');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Separator' }), 'underscore');
    expect(field('Hexadecimal')).toHaveValue('0xde_ad_be_ef');
  });

  it('copies a field as it is shown, and says so', async () => {
    const { user, writeText } = setup();
    await user.type(field('Decimal'), '255');
    await user.click(screen.getByRole('button', { name: 'Copy (Hexadecimal)' }));
    expect(writeText).toHaveBeenCalledWith('FF');
    expect(live()).toHaveTextContent('Hexadecimal copied.');
  });

  it('says so, and selects the text, when the clipboard refuses', async () => {
    const { user } = setup({
      clipboard: { writeText: () => Promise.reject(new Error('denied')) },
    });
    await user.type(field('Decimal'), '255');
    await user.click(screen.getByRole('button', { name: 'Copy (Hexadecimal)' }));
    expect(
      await screen.findByText('Copy failed. Select the text and copy it by hand.'),
    ).toBeInTheDocument();
  });

  it('says so when there is no clipboard', async () => {
    const { user } = setup({ clipboard: null });
    await user.type(field('Decimal'), '255');
    await user.click(screen.getByRole('button', { name: 'Copy (Decimal)' }));
    expect(live()).toHaveTextContent('Copy failed');
  });

  it('points to the encoder for a text, and does not do it itself', () => {
    setup();
    const link = screen.getByRole('link', { name: /Encoder turns text into binary/u });
    expect(link).toHaveAttribute('href', '/developer/encode');
  });

  describe('bits', () => {
    it('shows the bits of the number and flips one when it is clicked', async () => {
      const { user } = setup();
      await user.type(field('Decimal'), '5');
      expect(bits()).toBe('00000101');
      await user.click(screen.getByRole('button', { name: 'Bit 1' }));
      expect(bits()).toBe('00000111');
      expect(field('Decimal')).toHaveValue('7');
      expect(field('Hexadecimal')).toHaveValue('7');
      expect(live()).toHaveTextContent('Bit 1 is now 1. The number is 7.');
    });

    it('flips bits on zero before anything is typed', async () => {
      const { user } = setup();
      await user.click(screen.getByRole('button', { name: 'Bit 7' }));
      expect(field('Decimal')).toHaveValue('128');
      expect(field('Binary')).toHaveValue('10000000');
    });

    it('is one stop of the Tab key, and the arrow keys move between the bits', async () => {
      const { user } = setup();
      const buttons = within(
        screen.getByRole('group', { name: 'Bits of the number' }),
      ).getAllByRole('button');
      expect(buttons.filter((button) => button.tabIndex === 0)).toHaveLength(1);
      screen.getByRole('button', { name: 'Bit 7' }).focus();
      await user.keyboard('{ArrowRight}');
      expect(screen.getByRole('button', { name: 'Bit 6' })).toHaveFocus();
      await user.keyboard('{ArrowLeft}{ArrowLeft}');
      expect(screen.getByRole('button', { name: 'Bit 7' })).toHaveFocus();
      await user.keyboard('{End}');
      expect(screen.getByRole('button', { name: 'Bit 0' })).toHaveFocus();
      await user.keyboard('{Home}');
      expect(screen.getByRole('button', { name: 'Bit 7' })).toHaveFocus();
      await user.keyboard('{ArrowLeft}');
      expect(screen.getByRole('button', { name: 'Bit 7' })).toHaveFocus();
    });

    it('flips the bit in focus with Space or Enter, from the keyboard alone', async () => {
      const { user } = setup();
      screen.getByRole('button', { name: 'Bit 7' }).focus();
      await user.keyboard(
        '{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}',
      );
      expect(screen.getByRole('button', { name: 'Bit 0' })).toHaveFocus();
      await user.keyboard(' ');
      expect(field('Decimal')).toHaveValue('1');
      await user.keyboard('{Enter}');
      expect(field('Decimal')).toHaveValue('0');
      // The focus stays on the bit, and it is the one the Tab key comes back to.
      expect(screen.getByRole('button', { name: 'Bit 0' })).toHaveFocus();
      expect(screen.getByRole('button', { name: 'Bit 0' }).tabIndex).toBe(0);
    });

    it('widens when the number grows, and greys the widths that are too small', async () => {
      const { user } = setup();
      await user.type(field('Decimal'), '300');
      expect(screen.getByRole('radio', { name: '16 bits' })).toBeChecked();
      expect(screen.getByRole('radio', { name: '8 bits' })).toBeDisabled();
      expect(screen.getAllByRole('group', { name: /^Byte / })).toHaveLength(2);
      await user.click(screen.getByRole('radio', { name: '32 bits' }));
      expect(screen.getAllByRole('group', { name: /^Byte / })).toHaveLength(4);
      expect(bits()).toBe('00000000000000000000000100101100');
    });

    it('reads the bits as signed: 255 is -1 in 8 bits', async () => {
      const { user } = setup();
      await user.type(field('Decimal'), '255');
      await user.click(screen.getByRole('checkbox', { name: 'Signed (two’s complement)' }));
      expect(field('Decimal')).toHaveValue('-1');
      expect(bits()).toBe('11111111');
    });

    it('says when the number is beyond 64 bits, and shows no bits', async () => {
      const { user } = setup();
      await user.type(field('Decimal'), '18446744073709551616');
      expect(
        screen.getByText('This number needs 65 bits: the bit view stops at 64.'),
      ).toBeInTheDocument();
      expect(screen.queryByRole('group', { name: 'Bits of the number' })).not.toBeInTheDocument();
      expect(
        screen
          .getAllByRole('radio', { name: /bits$/u })
          .every((radio) => (radio as HTMLInputElement).disabled),
      ).toBe(true);
    });

    it('offers to untick Signed for a number that fits 64 bits unsigned only', async () => {
      const { user } = setup();
      await user.type(field('Decimal'), '-1');
      await user.clear(field('Decimal'));
      await user.type(field('Decimal'), '18446744073709551615');
      expect(
        screen.getByText('Untick “Signed” to read it as 64 unsigned bits.'),
      ).toBeInTheDocument();
      await user.click(screen.getByRole('checkbox', { name: 'Signed (two’s complement)' }));
      expect(bits()).toBe('1'.repeat(64));
    });
  });

  describe('two’s complement', () => {
    it('shows nothing before a number is typed', () => {
      setup();
      expect(
        screen.queryByRole('heading', { name: 'In 8, 16, 32 and 64 bits' }),
      ).not.toBeInTheDocument();
    });

    it('writes a negative number in the four widths', async () => {
      const { user } = setup();
      await user.type(field('Decimal'), '-2');
      const section = screen.getByRole('region', { name: 'In 8, 16, 32 and 64 bits' });
      const rows = within(section).getAllByRole('listitem');
      expect(rows).toHaveLength(4);
      expect(rows[0]).toHaveTextContent('8 bits');
      expect(rows[0]).toHaveTextContent('1111 1110');
      expect(rows[0]).toHaveTextContent(/Hexadecimal\s*FE$/);
      expect(rows[1]).toHaveTextContent('1111 1111 1111 1110');
      expect(rows[2]).toHaveTextContent('FFFF FFFE');
      expect(rows[3]).toHaveTextContent('FFFF FFFF FFFF FFFE');
    });

    it('says in which widths a number fits', async () => {
      const { user } = setup();
      await user.type(field('Decimal'), '200');
      const rows = within(
        screen.getByRole('region', { name: 'In 8, 16, 32 and 64 bits' }),
      ).getAllByRole('listitem');
      expect(rows[0]).toHaveTextContent('Fits unsigned only');
      expect(rows[1]).toHaveTextContent('Fits');
      await user.clear(field('Decimal'));
      await user.type(field('Decimal'), '70000');
      const next = within(
        screen.getByRole('region', { name: 'In 8, 16, 32 and 64 bits' }),
      ).getAllByRole('listitem');
      expect(next[0]).toHaveTextContent('Does not fit');
      expect(next[0]?.querySelector('dl')).toBeNull();
    });
  });

  describe('addresses', () => {
    it('puts the field of the address first', () => {
      setup({ preset: 'hex' });
      expect(screen.getAllByRole('textbox')[0]).toBe(field('Hexadecimal'));
    });

    it('opens the two’s complement address on a negative number', () => {
      setup({ preset: 'twos' });
      expect(field('Decimal')).toHaveValue('-42');
      expect(screen.getByRole('checkbox', { name: 'Signed (two’s complement)' })).toBeChecked();
      expect(bits()).toBe('11010110');
    });
  });

  describe('in French', () => {
    it('speaks French, with a no-break space before the colon', async () => {
      const { user } = setup({ locale: 'fr' });
      expect(screen.getByRole('heading', { name: 'Bases numériques' })).toBeInTheDocument();
      await user.type(field('Binaire'), '12');
      expect(screen.getByRole('alert')).toHaveTextContent(
        '« 2 » n’est pas un chiffre en binaire (position 2).',
      );
      expect(screen.getByText('Chiffres : 0–9, A–F')).toBeInTheDocument();
    });
  });
});
