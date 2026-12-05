import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import { Catalog } from '../catalog/Catalog';
import type { Locale } from '../i18n/Locale';
import { LocaleContext } from '../i18n/LocaleContext';
import { Sidebar } from './Sidebar';

const catalog = new Catalog([
  {
    id: 'pdf',
    path: '/pdf',
    name: { en: 'PDF', fr: 'PDF' },
    title: { en: 'PDF tools', fr: 'Outils PDF' },
    summary: { en: 'A family.', fr: 'Une famille.' },
    icon: 'file',
    tint: 'coral',
    shownOnHome: 1,
    tools: [
      {
        id: 'a',
        name: { en: 'Tool A', fr: 'Outil A' },
        summary: { en: 'A tool.', fr: 'Un outil.' },
        icon: 'file',
        aliases: ['a'],
      },
    ],
  },
  {
    id: 'data',
    path: '/data',
    name: { en: 'Data', fr: 'Données' },
    title: { en: 'Data tools', fr: 'Outils de données' },
    summary: { en: 'A family.', fr: 'Une famille.' },
    icon: 'table',
    tint: 'green',
    shownOnHome: 1,
    tools: [
      {
        id: 'b',
        name: { en: 'Tool B', fr: 'Outil B' },
        summary: { en: 'A tool.', fr: 'Un outil.' },
        icon: 'table',
        aliases: ['b'],
      },
    ],
  },
]);

/** The sidebar with its own folded state, as the shell keeps it. */
function Harness({
  startFolded,
  pathname,
  onOpenSearch,
}: {
  readonly startFolded: boolean;
  readonly pathname: string;
  readonly onOpenSearch: (query: string) => void;
}): React.JSX.Element {
  const [folded, setFolded] = useState(startFolded);
  return (
    <Sidebar
      catalog={catalog}
      pathname={pathname}
      currentFamily={pathname === '/pdf' ? 'pdf' : undefined}
      folded={folded}
      onOpenSearch={onOpenSearch}
      onToggle={() => {
        setFolded(!folded);
      }}
    />
  );
}

function renderSidebar(options: { folded?: boolean; pathname?: string; locale?: Locale } = {}): {
  onOpenSearch: ReturnType<typeof vi.fn>;
} {
  const onOpenSearch = vi.fn();
  render(
    <LocaleContext value={options.locale ?? 'en'}>
      <Harness
        startFolded={options.folded ?? true}
        pathname={options.pathname ?? '/'}
        onOpenSearch={onOpenSearch}
      />
    </LocaleContext>,
  );
  return { onOpenSearch };
}

function bar(): HTMLElement {
  return screen.getByRole('complementary', { name: 'Sidebar' });
}

describe('Sidebar, collapsed into a rail (D-049)', () => {
  it('keeps every entry of the mock-up, in its order, named by its label', () => {
    renderSidebar();
    const rail = bar();

    expect(rail).toHaveClass('is-rail');
    expect(
      within(rail)
        .getAllByRole('link')
        .map((link) => link.getAttribute('aria-label')),
    ).toEqual([
      'zap, home',
      'Home',
      'Recent',
      'Favorites',
      'PDF',
      'Data',
      'Suggest a tool',
      'Settings',
    ]);
    expect(within(rail).getByRole('button', { name: 'Search for a tool' })).toHaveAttribute(
      'aria-haspopup',
      'dialog',
    );
    expect(within(rail).getByRole('link', { name: 'PDF' })).toHaveAttribute('href', '/pdf');
  });

  it('leaves About, Shortcuts and Source code to the open sidebar', () => {
    renderSidebar();

    for (const name of ['About', 'Shortcuts', 'Source code']) {
      expect(within(bar()).queryByRole('link', { name })).not.toBeInTheDocument();
    }
  });

  it('keeps the two navigation landmarks, and only the families in the scrolling list', () => {
    renderSidebar();

    expect(within(bar()).getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    const families = within(bar()).getByRole('navigation', { name: 'Tools' });
    expect(within(families).getAllByRole('link')).toHaveLength(2);
  });

  it('tints every family, and marks the family of the page shown', () => {
    renderSidebar({ pathname: '/pdf' });

    const pdf = within(bar()).getByRole('link', { name: 'PDF' });
    const data = within(bar()).getByRole('link', { name: 'Data' });
    expect(pdf).toHaveClass('tint-coral');
    expect(data).toHaveClass('tint-green');
    expect(pdf).toHaveAttribute('aria-current', 'page');
    expect(data).not.toHaveAttribute('aria-current');
  });

  it('marks the page shown among the main pages', () => {
    renderSidebar({ pathname: '/settings' });

    expect(within(bar()).getByRole('link', { name: 'Settings' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(bar()).getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
  });

  it('opens the search from its button', async () => {
    const user = userEvent.setup();
    const { onOpenSearch } = renderSidebar();

    await user.click(within(bar()).getByRole('button', { name: 'Search for a tool' }));

    expect(onOpenSearch).toHaveBeenCalledWith('');
  });

  describe('tooltips', () => {
    // Staying while the pointer moves onto the tooltip (WCAG 1.4.13) is checked end to end.
    it('show the name on hover, and leave with the pointer', async () => {
      const user = userEvent.setup();
      renderSidebar();
      const pdf = within(bar()).getByRole('link', { name: 'PDF' });

      expect(screen.queryByText('PDF')).not.toBeInTheDocument();

      await user.hover(pdf);
      const tip = screen.getByText('PDF');
      expect(tip).toBeVisible();

      await user.unhover(pdf);
      expect(screen.queryByText('PDF')).not.toBeInTheDocument();
    });

    it('show the name on keyboard focus, and Escape closes them', async () => {
      const user = userEvent.setup();
      renderSidebar();
      act(() => {
        within(bar()).getByRole('link', { name: 'Home' }).focus();
      });

      expect(screen.getByText('Home')).toBeVisible();

      await user.keyboard('{Escape}');
      expect(screen.queryByText('Home')).not.toBeInTheDocument();
      expect(within(bar()).getByRole('link', { name: 'Home' })).toHaveFocus();

      await user.tab();
      expect(screen.getByText('Recent')).toBeVisible();
    });

    it('show one at a time: hovering an icon hides the tooltip of the focused one', async () => {
      const user = userEvent.setup();
      renderSidebar();
      act(() => {
        within(bar()).getByRole('link', { name: 'Home' }).focus();
      });
      expect(screen.getByText('Home')).toBeVisible();

      await user.hover(within(bar()).getByRole('link', { name: 'PDF' }));

      expect(screen.getByText('PDF')).toBeVisible();
      expect(screen.queryByText('Home')).not.toBeInTheDocument();
    });

    it('close when something scrolls, which would leave them behind', async () => {
      const user = userEvent.setup();
      renderSidebar();
      await user.hover(within(bar()).getByRole('link', { name: 'PDF' }));

      fireEvent.scroll(within(bar()).getByRole('navigation', { name: 'Tools' }));

      expect(screen.queryByText('PDF')).not.toBeInTheDocument();
    });

    it('give the name alone, without a count of tools', async () => {
      const user = userEvent.setup();
      renderSidebar();
      await user.hover(within(bar()).getByRole('link', { name: 'Data' }));

      expect(screen.getByText('Data').textContent).toBe('Data');
      expect(screen.queryByText(/1 tool/)).not.toBeInTheDocument();
    });

    it('add the shortcut to the search', () => {
      renderSidebar();
      act(() => {
        within(bar()).getByRole('button', { name: 'Search for a tool' }).focus();
      });

      expect(screen.getByText('Search for a tool')).toBeVisible();
      expect(screen.getByText('Ctrl K')).toBeVisible();
    });
  });
});

describe('Sidebar toggle button', () => {
  it('collapses and expands, says so to assistive tech, and keeps the focus', async () => {
    const user = userEvent.setup();
    renderSidebar({ folded: false });

    const collapse = within(bar()).getByRole('button', { name: 'Collapse the sidebar' });
    expect(collapse).toHaveAttribute('aria-expanded', 'true');
    expect(collapse).toHaveAttribute('aria-controls', 'sidebar');
    expect(bar()).toHaveAttribute('id', 'sidebar');

    await user.click(collapse);

    const expand = within(bar()).getByRole('button', { name: 'Expand the sidebar' });
    expect(expand).toHaveAttribute('aria-expanded', 'false');
    expect(expand).toHaveAttribute('aria-controls', 'sidebar');
    expect(expand).toHaveFocus();
    expect(bar()).toHaveClass('is-rail');

    await user.click(expand);

    expect(within(bar()).getByRole('button', { name: 'Collapse the sidebar' })).toHaveFocus();
    expect(bar()).not.toHaveClass('is-rail');
    expect(within(bar()).getByRole('link', { name: 'Shortcuts' })).toBeInTheDocument();
  });

  it('speaks French', () => {
    renderSidebar({ locale: 'fr' });

    const rail = screen.getByRole('complementary', { name: 'Barre latérale' });
    expect(
      within(rail).getByRole('button', { name: 'Déplier la barre latérale' }),
    ).toBeInTheDocument();
    expect(within(rail).getByRole('link', { name: 'Données' })).toBeInTheDocument();
    expect(within(rail).getByRole('link', { name: 'Proposer un outil' })).toBeInTheDocument();
  });
});
