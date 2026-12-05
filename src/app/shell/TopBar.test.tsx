import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../i18n/Locale';
import { LocaleContext } from '../i18n/LocaleContext';
import { TopBar, type Crumb } from './TopBar';

function renderBar(
  trail: readonly Crumb[],
  handlers: {
    onToggleTheme?: () => void;
    onBrowseTools?: () => void;
    onChangeLocale?: (locale: Locale) => void;
  } = {},
  locale: Locale = 'en',
): void {
  render(
    <LocaleContext value={locale}>
      <TopBar
        trail={trail}
        theme="light"
        onToggleTheme={handlers.onToggleTheme ?? (() => undefined)}
        onBrowseTools={handlers.onBrowseTools}
        onChangeLocale={handlers.onChangeLocale ?? (() => undefined)}
      />
    </LocaleContext>,
  );
}

describe('TopBar', () => {
  it('links every step of the trail but the page shown', () => {
    renderBar([{ label: 'Home', to: '/' }, { label: 'Settings' }]);
    const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });

    expect(within(trail).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    expect(within(trail).getByText('Settings')).toHaveAttribute('aria-current', 'page');
    expect(within(trail).getAllByRole('link')).toHaveLength(1);
  });

  it('shows no trail on a tool page, which has its own', () => {
    renderBar([]);

    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.getByText('Everything stays on this device')).toBeInTheDocument();
  });

  it('switches the theme', async () => {
    const user = userEvent.setup();
    const onToggleTheme = vi.fn();
    renderBar([], { onToggleTheme });

    await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }));

    expect(onToggleTheme).toHaveBeenCalledOnce();
  });

  it('carries the logo, for phones, where the sidebar is gone (D-049)', () => {
    renderBar([]);

    expect(screen.getByRole('link', { name: 'zap, home' })).toHaveAttribute('href', '/');
  });

  it('opens the families from a button only when asked to (tool pages on a phone)', async () => {
    const user = userEvent.setup();
    const onBrowseTools = vi.fn();
    renderBar([], { onBrowseTools });

    const tools = screen.getByRole('button', { name: 'Tools' });
    expect(tools).toHaveAttribute('aria-haspopup', 'dialog');
    await user.click(tools);

    expect(onBrowseTools).toHaveBeenCalledOnce();
  });

  it('has no families button elsewhere', () => {
    renderBar([]);

    expect(screen.queryByRole('button', { name: 'Tools' })).not.toBeInTheDocument();
  });

  it('offers English and French in a menu showing the current language (D-042)', async () => {
    const user = userEvent.setup();
    const onChangeLocale = vi.fn();
    renderBar([], { onChangeLocale });
    const menu = screen.getByRole('combobox', { name: 'Language' });

    expect(menu).toHaveValue('en');
    expect(
      within(menu)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['EN', 'FR']);

    await user.selectOptions(menu, 'fr');

    expect(onChangeLocale).toHaveBeenCalledWith('fr');
  });

  it('speaks French when the page is in French', () => {
    renderBar([], {}, 'fr');

    expect(screen.getByRole('combobox', { name: 'Langue' })).toHaveValue('fr');
    expect(screen.getByText('Tout reste sur cet appareil')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Passer en mode sombre' })).toBeInTheDocument();
  });
});
