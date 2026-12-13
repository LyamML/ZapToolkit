import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LocaleContext } from '../../app/i18n/LocaleContext';
import { CategoryBar } from './CategoryBar';

/** Gives the bar a size, since jsdom lays nothing out. */
function size(bar: HTMLElement, scrollLeft: number, clientWidth = 600, scrollWidth = 900): void {
  Object.defineProperty(bar, 'clientWidth', { configurable: true, value: clientWidth });
  Object.defineProperty(bar, 'scrollWidth', { configurable: true, value: scrollWidth });
  bar.scrollLeft = scrollLeft;
  fireEvent.scroll(bar);
}

function renderBar() {
  return render(
    <LocaleContext.Provider value="fr">
      <CategoryBar current="length" label="Catégorie" panelId="panel" onSelect={vi.fn()} />
    </LocaleContext.Provider>,
  );
}

describe('CategoryBar', () => {
  it('fades the side where more tiles hide, and offers to scroll there (D-069 § 1)', async () => {
    const user = userEvent.setup();
    renderBar();
    const bar = screen.getByRole('tablist', { name: 'Catégorie' });
    act(() => {
      size(bar, 0);
    });
    expect(bar).toHaveClass('is-more-after');
    expect(bar).not.toHaveClass('is-more-before');
    expect(screen.queryByRole('button', { name: 'Catégories précédentes' })).toBeNull();

    const scrollBy = vi.fn();
    bar.scrollBy = scrollBy;
    await user.click(screen.getByRole('button', { name: 'Catégories suivantes' }));
    expect(scrollBy).toHaveBeenCalledWith(expect.objectContaining({ left: 360 }));

    act(() => {
      size(bar, 300);
    });
    expect(bar).toHaveClass('is-more-before');
    expect(bar).not.toHaveClass('is-more-after');
    await user.click(screen.getByRole('button', { name: 'Catégories précédentes' }));
    expect(scrollBy).toHaveBeenLastCalledWith(expect.objectContaining({ left: -360 }));
  });

  it('shows neither fade nor button when every tile fits', () => {
    renderBar();
    const bar = screen.getByRole('tablist', { name: 'Catégorie' });
    act(() => {
      size(bar, 0, 900, 900);
    });
    expect(bar).not.toHaveClass('is-more-after');
    expect(screen.queryByRole('button', { name: /^Catégories/ })).toBeNull();
  });
});
