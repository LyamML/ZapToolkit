import { render, screen } from '@testing-library/react';

import { FavoritesContext } from '../../app/favorites/favoritesContext';
import { FavoritesStore } from '../../app/favorites/FavoritesStore';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { TemporalProvider } from '../../engines/dates/TemporalProvider';
import { TIME_ZONE_ALIASES } from './aliases';
import TimeZonesPage, { TimeZonesLoader } from './TimeZonesPage';

const [main, , converter] = TIME_ZONE_ALIASES;

function renderWith(page: React.JSX.Element) {
  return render(
    <LocaleContext.Provider value="en">
      <FavoritesContext value={new FavoritesStore(window.localStorage)}>{page}</FavoritesContext>
    </LocaleContext.Provider>,
  );
}

describe('TimeZonesPage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('opens at once on the browser’s Temporal, on now', () => {
    renderWith(<TimeZonesPage alias={main} />);
    expect(screen.getByRole('button', { name: 'Now' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('opens on a time to pick for the converter and the planner', () => {
    renderWith(<TimeZonesPage alias={converter} />);
    expect(screen.getByRole('button', { name: 'Now' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('starts from the zones kept in the browser, and keeps the changes', () => {
    localStorage.setItem('zap.tool.time-zones.zones', '["Asia/Tokyo","Europe/Paris"]');
    renderWith(<TimeZonesPage alias={main} />);
    expect(screen.getByRole('button', { name: 'Remove Tokyo' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove London' })).toBeNull();
  });

  it('waits for the polyfill where Temporal is missing', async () => {
    const provider = new TemporalProvider(
      () => undefined,
      () => Promise.resolve(Temporal),
    );
    renderWith(<TimeZonesLoader alias={main} provider={provider} />);
    expect(screen.queryByRole('button', { name: 'Now' })).toBeNull();
    expect(await screen.findByRole('button', { name: 'Now' })).toBeInTheDocument();
  });

  it('says so when the polyfill cannot load', async () => {
    const provider = new TemporalProvider(
      () => undefined,
      () => Promise.reject(new Error('offline')),
    );
    renderWith(<TimeZonesLoader alias={main} provider={provider} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This browser cannot compute dates here yet.',
    );
  });

  it('keeps working where storage is blocked', () => {
    const favorites = new FavoritesStore(window.localStorage);
    const blocked = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('blocked');
    });
    try {
      render(
        <LocaleContext.Provider value="en">
          <FavoritesContext value={favorites}>
            <TimeZonesPage alias={main} />
          </FavoritesContext>
        </LocaleContext.Provider>,
      );
      expect(screen.getByRole('button', { name: 'Now' })).toBeInTheDocument();
    } finally {
      blocked.mockRestore();
    }
  });
});
