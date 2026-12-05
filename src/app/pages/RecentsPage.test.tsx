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

    expect(screen.getByText('Aucun fichier pour l’instant.')).toBeInTheDocument();
    expect(screen.getByText('Aucun outil pour l’instant.')).toBeInTheDocument();
  });

  it('lists the recent files and tools, each leading to its tool', () => {
    const history = new LocalHistory(window.localStorage);
    history.filesOpened(['contrat.pdf'], 'pdf-organizer', new Date());
    history.toolOpened('pdf-organizer', new Date());
    renderRecents(history);

    const files = screen.getByRole('region', { name: 'Fichiers' });
    expect(within(files).getByRole('link', { name: /contrat\.pdf/ })).toHaveAttribute(
      'href',
      '/pdf/organiser',
    );
    const tools = screen.getByRole('region', { name: 'Outils' });
    expect(within(tools).getByRole('link', { name: /Réorganiser PDF/ })).toHaveTextContent(
      'aujourd’hui',
    );
  });

  it('skips tools the catalogue does not know', () => {
    const history = new LocalHistory(window.localStorage);
    history.toolOpened('gone', new Date());
    renderRecents(history);

    expect(within(screen.getByRole('region', { name: 'Outils' })).queryAllByRole('link')).toEqual(
      [],
    );
  });

  it('says when a history is off, with a link to the setting (D-036)', () => {
    const history = new LocalHistory(window.localStorage);
    history.change('recentFiles', false);
    history.change('recentTools', false);
    renderRecents(history);

    expect(screen.getByText(/Zap ne garde pas tes fichiers récents/)).toBeInTheDocument();
    expect(screen.getByText(/Zap ne garde pas tes outils récents/)).toBeInTheDocument();
    for (const link of screen.getAllByRole('link', { name: 'Changer ce réglage' })) {
      expect(link).toHaveAttribute('href', '/parametres');
    }
  });
});
