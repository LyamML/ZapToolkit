import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { FavoritesContext } from '../../app/favorites/favoritesContext';
import { FavoritesStore } from '../../app/favorites/FavoritesStore';
import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { UNIT_ALIASES } from './aliases';
import UnitConverterPage from './UnitConverterPage';

function renderAt(path: string, locale: Locale = 'fr') {
  const alias = UNIT_ALIASES.find((candidate) => candidate.path === path);
  if (alias === undefined) throw new Error(`No alias ${path}`);
  return render(
    <LocaleContext.Provider value={locale}>
      <FavoritesContext value={new FavoritesStore(window.localStorage)}>
        <UnitConverterPage alias={alias} />
      </FavoritesContext>
    </LocaleContext.Provider>,
  );
}

const fromField = (): HTMLInputElement => screen.getByRole('textbox', { name: /^De/ });
const toField = (): HTMLInputElement => screen.getByRole('textbox', { name: /^Vers/ });

describe('UnitConverter', () => {
  it('opens on 1 mi in km, with its formula and every unit (nominal)', async () => {
    renderAt('/math/units');
    expect(await screen.findByRole('heading', { name: 'Convertisseur d’unités' })).toBeVisible();
    expect(fromField()).toHaveValue('1');
    expect(toField()).toHaveValue('1,609344');
    expect(screen.getByText('km = mi × 1,609344')).toBeVisible();
    expect(screen.getByRole('heading', { name: '1 mi dans toutes les unités' })).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Longueur' })).toHaveAttribute('aria-selected', 'true');
  });

  it('converts as the user types, in either field (2.1, A1)', async () => {
    const user = userEvent.setup();
    renderAt('/math/units');
    await screen.findByRole('tablist');
    await user.clear(fromField());
    await user.type(fromField(), '2');
    expect(toField()).toHaveValue('3,218688');
    await user.clear(toField());
    await user.type(toField(), '1,609344');
    expect(fromField()).toHaveValue('1');
  });

  it('shows the value read when the number has a thousands separator (2.3)', async () => {
    const user = userEvent.setup();
    renderAt('/math/units');
    await user.clear(await screen.findByRole('textbox', { name: /^De/ }));
    await user.type(fromField(), '1.234,5');
    expect(screen.getByText(/^Lu/).textContent).toBe('Lu\u00a0: 1\u202f234,5');
  });

  it('swaps the units and keeps the number (A3)', async () => {
    const user = userEvent.setup();
    renderAt('/math/units/bytes');
    await user.click(await screen.findByRole('button', { name: 'Inverser\u00a0: Gio vers Go' }));
    expect(fromField()).toHaveValue('500');
    expect(screen.getByRole('combobox', { name: 'Unité de départ' })).toHaveValue('gib');
    expect(toField()).toHaveValue('536,870912');
  });

  it('changes category with the keyboard, on the example of the category (A4)', async () => {
    const user = userEvent.setup();
    renderAt('/math/units');
    const length = await screen.findByRole('tab', { name: 'Longueur' });
    length.focus();
    await user.keyboard('{ArrowRight}');
    const area = screen.getByRole('tab', { name: 'Surface' });
    expect(area).toHaveAttribute('aria-selected', 'true');
    expect(area).toHaveFocus();
    expect(fromField()).toHaveValue('1000');
    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Consommation' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Longueur' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowLeft}{Home}');
    expect(screen.getByRole('tab', { name: 'Longueur' })).toHaveFocus();
    await user.click(screen.getByRole('tab', { name: 'Température' }));
    expect(fromField()).toHaveValue('72');
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Température');
  });

  it('takes a line of the list as the unit to convert to (A5)', async () => {
    const user = userEvent.setup();
    renderAt('/math/units');
    const list = await screen.findByRole('region', { name: '1 mi dans toutes les unités' });
    await user.click(within(list).getByRole('button', { name: /^Pied/ }));
    expect(screen.getByRole('combobox', { name: 'Unité d’arrivée' })).toHaveValue('ft');
    expect(toField()).toHaveValue('5280');
  });

  it('copies a value without grouping, and says so for 2 seconds (2.5, A6)', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    renderAt('/math/units');
    await user.click(await screen.findByRole('button', { name: 'Copier 160934,4 cm' }));
    expect(writeText).toHaveBeenCalledWith('160934,4');
    expect(screen.getByRole('status')).toHaveTextContent('Copié');
    await user.click(screen.getByRole('button', { name: 'Copier 1,609344' }));
    expect(writeText).toHaveBeenLastCalledWith('1,609344');
  });

  it('clears « Copié » after 2 seconds', async () => {
    vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    renderAt('/math/units');
    const button = await screen.findByRole('button', { name: 'Copier 1,609344' });
    vi.useFakeTimers();
    try {
      await act(async () => {
        button.click();
        await Promise.resolve();
      });
      expect(screen.getByRole('status')).toHaveTextContent('Copié');
      act(() => {
        vi.advanceTimersByTime(2_000);
      });
      expect(screen.getByRole('status')).toHaveTextContent('');
    } finally {
      vi.useRealTimers();
    }
  });

  it('says when the clipboard refuses (E7)', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    renderAt('/math/units');
    await user.click(await screen.findByRole('button', { name: 'Copier 1,609344' }));
    const messages = await screen.findAllByText(
      'Copie impossible. Sélectionne le nombre et copie-le à la main.',
    );
    expect(messages[0]).toBeVisible();
  });

  it('marks a text that is not a number (E1)', async () => {
    const user = userEvent.setup();
    renderAt('/math/units');
    await user.clear(await screen.findByRole('textbox', { name: /^De/ }));
    await user.type(fromField(), 'abc');
    expect(fromField()).toHaveAttribute('aria-invalid', 'true');
    expect(fromField()).toHaveAccessibleDescription('Ce n’est pas un nombre.');
    expect(toField()).toHaveValue('');
    expect(screen.getByRole('heading', { name: 'Dans toutes les unités' })).toBeVisible();
  });

  it('refuses a temperature below the absolute zero (E3)', async () => {
    const user = userEvent.setup();
    renderAt('/math/units/temperature');
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Unité de départ' }), 'c');
    await user.clear(fromField());
    await user.type(fromField(), '-300');
    expect(fromField()).toHaveAccessibleDescription(
      '\u2212300\u00a0°C est sous le zéro absolu (\u2212273,15\u00a0°C).',
    );
  });

  it('writes very large numbers as powers of ten, read out in words (A7)', async () => {
    const user = userEvent.setup();
    renderAt('/math/units', 'en');
    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'Unit to convert from' }),
      'm',
    );
    await user.selectOptions(screen.getByRole('combobox', { name: 'Unit to convert to' }), 'mi');
    const from = screen.getByRole('textbox', { name: /^From/ });
    await user.clear(from);
    await user.type(from, '1e30');
    expect(screen.getByRole('textbox', { name: /^To/ })).toHaveValue('6.21371192237 × 10²⁶');
    expect(
      screen.getAllByText('6.21371192237 times ten to the power of 26')[0],
    ).toBeInTheDocument();
  });

  it('loads the temperature example from the help', async () => {
    const user = userEvent.setup();
    renderAt('/math/units');
    await user.click(await screen.findByText('Comment ça marche'));
    await user.click(screen.getByRole('button', { name: 'Essayer 72\u00a0°F en\u00a0°C' }));
    expect(fromField()).toHaveValue('72');
    expect(toField()).toHaveValue('22,2222222222');
    expect(screen.getByText('°C = (°F \u2212 32) × 5 \u2044 9')).toBeVisible();
  });

  it('writes each kind of formula', async () => {
    const user = userEvent.setup();
    renderAt('/math/units/temperature');
    const to = await screen.findByRole('combobox', { name: 'Unité d’arrivée' });
    await user.selectOptions(to, 'r');
    expect(screen.getByText('°R = °F + 459,67')).toBeVisible();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Unité de départ' }), 'c');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Unité d’arrivée' }), 'f');
    expect(screen.getByText('°F = °C × 9 \u2044 5 + 32')).toBeVisible();
    await user.click(screen.getByRole('tab', { name: 'Consommation' }));
    expect(screen.getByText('mpg US = 235,214583333 ÷ L/100 km')).toBeVisible();
    await user.click(screen.getByRole('tab', { name: 'Longueur' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Unité de départ' }), 'm');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Unité d’arrivée' }), 'nm');
    expect(screen.getByText(/^nm = m/).textContent).toBe('nm = m × 1\u202f000\u202f000\u202f000');
  });
});
