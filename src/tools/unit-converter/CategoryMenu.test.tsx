import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import { LocaleContext } from '../../app/i18n/LocaleContext';
import type { CategoryId } from '../../engines/units/UnitCatalog';
import { CategoryMenu } from './CategoryMenu';

function Harness(): React.JSX.Element {
  const [current, setCurrent] = useState<CategoryId>('length');
  return (
    <LocaleContext.Provider value="en">
      <CategoryMenu
        current={current}
        label="Category"
        buttonLabel={`Category: ${current}`}
        onSelect={setCurrent}
      />
      <button type="button">Elsewhere</button>
    </LocaleContext.Provider>
  );
}

describe('CategoryMenu', () => {
  it('opens on the chosen category, moves with the arrows and chooses with Enter', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const button = screen.getByRole('button', { name: 'Category: length' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menuitemradio', { name: 'Length' })).toHaveFocus();
    expect(screen.getByRole('menuitemradio', { name: 'Length' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('menuitemradio', { name: 'Area' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitemradio', { name: 'Temperature' })).toHaveFocus();
    await user.keyboard('{ArrowUp}{ArrowLeft}');
    expect(screen.getByRole('menuitemradio', { name: 'Length' })).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByRole('menuitemradio', { name: 'Fuel economy' })).toHaveFocus();
    await user.keyboard('{Home}{Enter}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{ArrowRight}{ArrowRight}{Enter}');
    expect(screen.getByRole('button', { name: 'Category: volume' })).toHaveFocus();
  });

  it('closes with Escape and gives the focus back to the button', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Category: length' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Category: length' })).toHaveFocus();
  });

  it('closes with Tab, and with a press outside', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Category: length' }));
    await user.tab();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Category: length' }));
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('chooses a category with a click, and closes on the same one', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Category: length' }));
    await user.click(screen.getByRole('menuitemradio', { name: 'Energy' }));
    expect(screen.getByRole('button', { name: 'Category: energy' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Category: energy' }));
    await user.click(screen.getByRole('menuitemradio', { name: 'Energy' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Category: energy' }));
    await user.click(screen.getByRole('button', { name: 'Category: energy' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
