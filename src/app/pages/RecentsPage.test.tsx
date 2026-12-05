import { render, screen, within } from '@testing-library/react';

import { catalog } from '../catalog/catalogData';
import { LocalHistory } from '../local/LocalHistory';
import { RecentsPage } from './RecentsPage';

function renderRecents(history = new LocalHistory(window.localStorage)): LocalHistory {
  render(<RecentsPage catalog={catalog} history={history} />);
  return history;
}

describe('RecentsPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('says plainly when nothing was opened yet', () => {
    renderRecents();

    expect(screen.getByText('No files yet.')).toBeInTheDocument();
    expect(screen.getByText('No tools yet.')).toBeInTheDocument();
  });

  it('lists the recent files and tools, each leading to its tool', () => {
    const history = new LocalHistory(window.localStorage);
    history.filesOpened(['contract.pdf'], 'pdf-organizer', new Date());
    history.toolOpened('pdf-organizer', new Date());
    renderRecents(history);

    const files = screen.getByRole('region', { name: 'Files' });
    expect(within(files).getByRole('link', { name: /contract\.pdf/ })).toHaveAttribute(
      'href',
      '/pdf/organize',
    );
    const tools = screen.getByRole('region', { name: 'Tools' });
    expect(within(tools).getByRole('link', { name: /Organize PDF/ })).toHaveTextContent('today');
  });

  it('skips tools the catalogue does not know', () => {
    const history = new LocalHistory(window.localStorage);
    history.toolOpened('gone', new Date());
    renderRecents(history);

    expect(within(screen.getByRole('region', { name: 'Tools' })).queryAllByRole('link')).toEqual(
      [],
    );
  });

  it('says when a history is off, with a link to the setting (D-036)', () => {
    const history = new LocalHistory(window.localStorage);
    history.change('recentFiles', false);
    history.change('recentTools', false);
    renderRecents(history);

    expect(screen.getByText(/Zap does not keep your recent files/)).toBeInTheDocument();
    expect(screen.getByText(/Zap does not keep your recent tools/)).toBeInTheDocument();
    for (const link of screen.getAllByRole('link', { name: 'Change this setting' })) {
      expect(link).toHaveAttribute('href', '/settings');
    }
  });
});
