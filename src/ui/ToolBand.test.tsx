import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { FavoritesContext } from '../app/favorites/favoritesContext';
import { FavoritesStore } from '../app/favorites/FavoritesStore';
import { ToolBand } from './ToolBand';

describe('ToolBand', () => {
  it('names the tool, says what it does and has no breadcrumb (D-046)', () => {
    render(
      <ToolBand
        toolId="qr-code"
        toolName="QR code"
        description="Make a QR code."
        icon="qr"
        tint="yellow"
      />,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'QR code' })).toBeInTheDocument();
    expect(screen.getByText('Make a QR code.')).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(document.querySelector('.tool-band-icon')).toHaveClass('tool-band-icon-yellow');
  });

  it.each(['coral', 'blue', 'green', 'violet', 'yellow'] as const)(
    'colours the icon square with the tint of the family: %s',
    (tint) => {
      render(<ToolBand toolId="t" toolName="T" description="" icon="file" tint={tint} />);

      expect(document.querySelector('.tool-band-icon')).toHaveClass(`tool-band-icon-${tint}`);
    },
  );

  it('adds the tool to the favourites with its star', async () => {
    window.localStorage.clear();
    const favorites = new FavoritesStore(window.localStorage);
    render(
      <FavoritesContext value={favorites}>
        <ToolBand
          toolId="pdf-organizer"
          toolName="Organize PDF"
          description=""
          icon="file"
          tint="coral"
        />
      </FavoritesContext>,
    );

    await userEvent.click(screen.getByRole('button', { name: /^Add to favou?rites$/ }));

    expect(favorites.has('pdf-organizer')).toBe(true);
  });

  it('keeps the name whole by showing the star alone when the name would be cut', () => {
    const scrollWidth = vi
      .spyOn(HTMLElement.prototype, 'scrollWidth', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return this.tagName === 'H1' ? 378 : 0;
      });
    const clientWidth = vi
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return this.tagName === 'H1' ? 314 : 661;
      });
    try {
      render(
        <ToolBand
          toolId="unit-converter"
          toolName="Convertisseur d’unités"
          description="Longueurs, poids…"
          icon="units"
          tint="violet"
        />,
      );
      expect(document.querySelector('.tool-band')).toHaveClass('is-tight');
    } finally {
      scrollWidth.mockRestore();
      clientWidth.mockRestore();
    }
  });

  it('leaves the band as it is when the name fits', () => {
    render(<ToolBand toolId="t" toolName="T" description="" icon="file" tint="coral" />);

    expect(document.querySelector('.tool-band')).not.toHaveClass('is-tight');
  });
});
