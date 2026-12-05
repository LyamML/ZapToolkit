import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { TopBar, type Crumb } from './TopBar';

function renderBar(
  trail: readonly Crumb[],
  handlers: { onToggleTheme?: () => void; onOpenSidebar?: () => void } = {},
): void {
  render(
    <TopBar
      trail={trail}
      theme="light"
      onToggleTheme={handlers.onToggleTheme ?? (() => undefined)}
      onOpenSidebar={handlers.onOpenSidebar ?? (() => undefined)}
    />,
  );
}

describe('TopBar', () => {
  it('links every step of the trail but the page shown', () => {
    renderBar([{ label: 'Accueil', to: '/' }, { label: 'Paramètres' }]);
    const trail = screen.getByRole('navigation', { name: 'Fil d’Ariane' });

    expect(within(trail).getByRole('link', { name: 'Accueil' })).toHaveAttribute('href', '/');
    expect(within(trail).getByText('Paramètres')).toHaveAttribute('aria-current', 'page');
    expect(within(trail).getAllByRole('link')).toHaveLength(1);
  });

  it('shows no trail on a tool page, which has its own', () => {
    renderBar([]);

    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.getByText('Tout reste sur cet appareil')).toBeInTheDocument();
  });

  it('switches the theme and shows the sidebar again on demand', async () => {
    const user = userEvent.setup();
    const onToggleTheme = vi.fn();
    const onOpenSidebar = vi.fn();
    renderBar([], { onToggleTheme, onOpenSidebar });

    await user.click(screen.getByRole('button', { name: 'Passer en mode sombre' }));
    await user.click(screen.getByRole('button', { name: 'Afficher la barre latérale' }));

    expect(onToggleTheme).toHaveBeenCalledOnce();
    expect(onOpenSidebar).toHaveBeenCalledOnce();
  });
});
