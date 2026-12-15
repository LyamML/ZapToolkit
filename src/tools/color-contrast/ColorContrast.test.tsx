import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { ColorContrast, type ClipboardAccess } from './ColorContrast';
import { ColorContrastSession } from './ColorContrastSession';

interface Setup {
  readonly locale?: Locale;
  readonly text?: string;
  readonly background?: string;
  readonly clipboard?: ClipboardAccess | null;
}

function setup({ locale = 'en', text = '#777777', background = '#ffffff', clipboard }: Setup = {}) {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const writer = clipboard === null ? undefined : (clipboard ?? { writeText });
  const session = new ColorContrastSession({ text, background });
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <ColorContrast session={session} clipboard={writer} />
    </LocaleContext.Provider>,
  );
  return { ...view, user, session, writeText };
}

const textField = (): HTMLElement => screen.getByRole('textbox', { name: 'Text color' });
const backgroundField = (): HTMLElement =>
  screen.getByRole('textbox', { name: 'Background color' });

/** The verdict of a level: its row, and whether it reads Pass or Fail. */
function verdict(level: string): string {
  const row = screen.getByText(level).closest('li');
  if (row === null) throw new Error(level);
  return within(row).getByText(/^(Pass|Fail)$/).textContent;
}

describe('ColorContrast', () => {
  it('shows the ratio and the level reached by the pair, with a preview', () => {
    setup();
    expect(screen.getByText('4.47:1')).toBeInTheDocument();
    expect(verdict('AA · Normal text')).toBe('Fail');
    expect(verdict('AA · Large text')).toBe('Pass');
    expect(verdict('AAA · Normal text')).toBe('Fail');
    expect(verdict('Interface components and graphics')).toBe('Pass');
    expect(screen.getByText('Only large text and interface components pass.')).toBeInTheDocument();
    expect(screen.getByTestId('preview')).toHaveStyle({
      color: 'rgb(119, 119, 119)',
      backgroundColor: 'rgb(255, 255, 255)',
    });
  });

  it('measures again as a colour is typed, and reads names, rgb() and hsl()', async () => {
    const { user } = setup();
    await user.clear(textField());
    await user.type(textField(), 'black');
    expect(screen.getByText('21:1')).toBeInTheDocument();
    expect(screen.getByText('This pair passes every level, AAA included.')).toBeInTheDocument();
    expect(screen.getByText(/Lc 106/)).toBeInTheDocument();
    await user.clear(backgroundField());
    await user.type(backgroundField(), 'hsl(0 0% 0%)');
    expect(screen.getByText('1:1')).toBeInTheDocument();
  });

  it('takes a colour from the native picker', () => {
    setup();
    fireEvent.change(screen.getByLabelText('Pick the text color with the color picker'), {
      target: { value: '#000000' },
    });
    expect(textField()).toHaveValue('#000000');
    expect(screen.getByText('21:1')).toBeInTheDocument();
  });

  it('says when a colour cannot be read, and measures nothing meanwhile', async () => {
    const { user } = setup();
    await user.type(textField(), 'x');
    expect(screen.getByRole('alert')).toHaveTextContent('Not a color I can read');
    expect(textField()).toBeInvalid();
    expect(screen.getByText('Type or pick two colors to see their contrast.')).toBeInTheDocument();
    expect(screen.queryByText(/:1$/)).not.toBeInTheDocument();
  });

  it('swaps the colours', async () => {
    const { user } = setup({ text: '#000000', background: 'tomato' });
    await user.click(screen.getByRole('button', { name: 'Swap the two colors' }));
    expect(textField()).toHaveValue('tomato');
    expect(backgroundField()).toHaveValue('#000000');
    expect(screen.getByText('Colors swapped.')).toBeInTheDocument();
  });

  it('suggests the closest passing colours and applies one', async () => {
    const { user } = setup();
    const list = screen.getByRole('list', { name: 'Text color' });
    expect(within(list).getByText('Text color for AA')).toBeInTheDocument();
    const use = within(list).getByRole('button', { name: /^Use · Text color for AA · #/ });
    await user.click(use);
    expect(textField()).not.toHaveValue('#777777');
    expect(verdict('AA · Normal text')).toBe('Pass');
    // The pair now reaches AA, so the AA row of the text reads as reached.
    expect(within(list).getByText('Already reached')).toBeInTheDocument();
  });

  it('copies a suggested colour and says so', async () => {
    const { user, writeText } = setup();
    const list = screen.getByRole('list', { name: 'Background color' });
    await user.click(within(list).getByRole('button', { name: /^Copy · Background color for AA/ }));
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^#[0-9a-f]{6}$/));
    expect(await screen.findByText(/^#[0-9a-f]{6} copied\.$/)).toBeInTheDocument();
  });

  it('says so when no lightness can reach a level', () => {
    setup({ text: '#888888', background: '#777777' });
    expect(screen.getAllByText('No lightness reaches it: change the other color.').length).toBe(2);
  });

  it('thanks the pair that needs no fix', () => {
    setup({ text: '#000000' });
    expect(screen.queryByRole('heading', { name: 'Closest colors that pass' })).toBeNull();
    expect(screen.getByText(/Nothing to fix/)).toBeInTheDocument();
  });

  it('explains how a translucent colour is measured', () => {
    setup({ text: '#00000080' });
    expect(screen.getByText(/The text is translucent/)).toHaveTextContent('#7f7f7f');
  });

  it('explains a translucent background, and both together', () => {
    const { unmount } = setup({ text: '#000000', background: '#00000080' });
    expect(screen.getByText(/The background is translucent/)).toHaveTextContent('#7f7f7f');
    unmount();
    setup({ text: '#ff000080', background: '#00000080' });
    expect(screen.getByText(/Both are translucent/)).toBeInTheDocument();
  });

  it('gives the APCA value as information, with its sign', () => {
    setup({ text: '#ffffff', background: '#888888' });
    expect(screen.getByText('Lc −68.5')).toBeInTheDocument();
    expect(screen.getByText(/not a requirement of WCAG 2\.x/)).toBeInTheDocument();
  });

  it('speaks French, with the ratio written the French way', () => {
    setup({ locale: 'fr' });
    expect(screen.getByText('4,47 : 1')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Couleur du texte' })).toBeInTheDocument();
    expect(screen.getAllByText('Échec').length).toBeGreaterThan(0);
  });

  it('works without a clipboard: nothing happens on Copy', async () => {
    const { user } = setup({ clipboard: null });
    await user.click(screen.getAllByRole('button', { name: /^Copy · / })[0] as HTMLElement);
    expect(screen.queryByText(/ copied\./)).not.toBeInTheDocument();
  });
});
