import { render, screen } from '@testing-library/react';

import { FavoritesContext } from '../../app/favorites/favoritesContext';
import { FavoritesStore } from '../../app/favorites/FavoritesStore';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { TemporalProvider } from '../../engines/dates/TemporalProvider';
import { DATE_ALIASES } from './aliases';
import DateConverterPage, { DateConverterLoader } from './DateConverterPage';

const alias = DATE_ALIASES[0];

function renderWith(page: React.JSX.Element) {
  return render(
    <LocaleContext.Provider value="fr">
      <FavoritesContext value={new FavoritesStore(window.localStorage)}>{page}</FavoritesContext>
    </LocaleContext.Provider>,
  );
}

describe('DateConverterPage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('opens at once on the browser’s Temporal', () => {
    renderWith(<DateConverterPage alias={alias} />);
    const field = screen.getByRole('textbox', { name: 'Date ou timestamp' });
    expect(field.getAttribute('value') ?? (field as HTMLInputElement).value).toMatch(/^\d{10}$/);
  });

  it('waits for the polyfill where Temporal is missing', async () => {
    const provider = new TemporalProvider(
      () => undefined,
      () => Promise.resolve(Temporal),
    );
    renderWith(<DateConverterLoader alias={alias} provider={provider} />);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(await screen.findByRole('textbox', { name: 'Date ou timestamp' })).toBeInTheDocument();
  });

  it('says so when the polyfill cannot load (E8)', async () => {
    const provider = new TemporalProvider(
      () => undefined,
      () => Promise.reject(new Error('offline')),
    );
    renderWith(<DateConverterLoader alias={alias} provider={provider} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ce navigateur ne sait pas encore calculer les dates ici.',
    );
  });

  it('starts from the zones kept in the browser', () => {
    localStorage.setItem('zap.tool.date-converter.zones', '["Asia/Tokyo"]');
    renderWith(<DateConverterPage alias={alias} />);
    expect(screen.getByRole('button', { name: 'Retirer Tokyo' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retirer UTC' })).toBeNull();
  });
});
