import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';

import { csvToDataHandoff, workshopHandoff } from '../../app/handoff/TextHandoff';
import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { saveFile } from '../../ui/saveFile';
import { CSV_ALIASES } from './aliases';
import { CsvWorkshop } from './CsvWorkshop';
import { CsvWorkshopSession } from './CsvWorkshopSession';
import { EXAMPLE_CSV } from './example';
import { outputName } from './rules';
import { InProcessCsv } from './testWorker';

vi.mock('../../ui/saveFile', () => ({ saveFile: vi.fn() }));

function aliasFor(slug: string): ToolAlias {
  const alias = CSV_ALIASES.find((candidate) => candidate.slug === slug);
  if (alias === undefined) throw new Error(`No alias ${slug}`);
  return alias;
}

function setUp({ slug = 'csv-workshop', locale = 'fr' }: { slug?: string; locale?: Locale } = {}) {
  const session = new CsvWorkshopSession(new InProcessCsv());
  const user = userEvent.setup();
  render(
    <StrictMode>
      <LocaleContext.Provider value={locale}>
        <CsvWorkshop alias={aliasFor(slug)} session={session} />
      </LocaleContext.Provider>
    </StrictMode>,
  );
  return { user, session };
}

async function openExample(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Essayer avec un exemple' }));
  await screen.findByRole('grid', { name: 'Tableau' });
}

function narrowScreen(): void {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(saveFile).mockClear();
  window.sessionStorage.clear();
});

describe('CsvWorkshop, empty screen', () => {
  it('offers to drop, choose, paste or try an example (spec 2.1, step 1)', () => {
    setUp();
    expect(screen.getByRole('heading', { name: 'Dépose un CSV ou un TSV' })).toBeInTheDocument();
    expect(screen.getByText('Choisir un fichier')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Coller du texte/ })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("'");
  });

  it('shows the sentence of an alias under the drop zone, and opens on its tab (A1)', async () => {
    const { user } = setUp({ slug: 'csv-validator' });
    expect(screen.getByText(/les guillemets jamais fermés/)).toBeInTheDocument();
    await openExample(user).catch(() => undefined);
    expect(
      await screen.findByRole('tab', { name: /Vérifier/, selected: true }),
    ).toBeInTheDocument();
  });

  it('opens a pasted text from its window', async () => {
    const { user } = setUp({ locale: 'en' });
    await user.click(screen.getByRole('button', { name: /Paste text/ }));
    const area = screen.getByRole('textbox', { name: 'Table text' });
    expect(area).toHaveFocus();
    await user.type(area, 'name,city{enter}Ada,Nantes');
    await user.click(screen.getByRole('button', { name: 'Open this text' }));
    expect(await screen.findByText('table.csv')).toBeInTheDocument();
    expect(screen.getByText('1 row × 2 columns')).toBeInTheDocument();
  });

  it('opens a file or a text pasted with Ctrl V anywhere', async () => {
    setUp({ locale: 'en' });
    const data = {
      files: [] as File[],
      getData: () => 'a;b\n1;2\n3;4\n',
    };
    act(() => {
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.assign(event, { clipboardData: data });
      document.body.dispatchEvent(event);
    });
    expect(await screen.findByText('2 rows × 2 columns')).toBeInTheDocument();
    act(() => {
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.assign(event, {
        clipboardData: { files: [new File(['x\n1\n'], 'pasted.csv')], getData: () => '' },
      });
      document.body.dispatchEvent(event);
    });
    expect(await screen.findByText('pasted.csv')).toBeInTheDocument();
  });

  it('refuses a file that is not a text, above the drop zone (E4)', async () => {
    const { session } = setUp();
    await act(() => session.openFiles([new File([new Uint8Array([0, 1, 0, 2])], 'photo.csv')]));
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('photo.csv Ce fichier n’est pas un texte.');
    expect(screen.getByRole('heading', { name: 'Dépose un CSV ou un TSV' })).toBeInTheDocument();
  });
});

describe('CsvWorkshop, table', () => {
  it('keeps the table when another file is refused, and says which file (E4)', async () => {
    const { user, session } = setUp();
    await openExample(user);
    await act(() => session.openFiles([new File([new Uint8Array([0, 1, 0, 2])], 'photo.csv')]));
    expect(screen.getByRole('grid', { name: 'Tableau' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      /photo\.csv\s*Ce fichier n’est pas un texte\./,
    );
  });

  it('sums up the example and links each number to its place (spec 2.1, step 4)', async () => {
    const { user } = setUp();
    await openExample(user);
    expect(screen.getByText('commandes-exemple.csv')).toBeInTheDocument();
    expect(screen.getByText('32 lignes × 7 colonnes')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '2 doublons' }));
    expect(screen.getByText('4 lignes sur 32')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Retirer le filtre Lignes en double' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '2 problèmes' }));
    expect(screen.getByRole('tab', { name: /Vérifier/, selected: true })).toBeInTheDocument();
  });

  it('sorts in three steps and says it with aria-sort (spec 2.3)', async () => {
    const { user } = setUp();
    await openExample(user);
    const header = () => screen.getByRole('columnheader', { name: /montant/ });
    const sort = screen.getByRole('button', { name: 'Trier par montant' });
    await user.click(sort);
    await waitFor(() => {
      expect(header()).toHaveAttribute('aria-sort', 'ascending');
    });
    await user.click(screen.getByRole('button', { name: 'Trier par montant' }));
    await waitFor(() => {
      expect(header()).toHaveAttribute('aria-sort', 'descending');
    });
    expect(screen.getByText(/tri : montant, décroissant/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Trier par montant' }));
    await waitFor(() => {
      expect(header()).toHaveAttribute('aria-sort', 'none');
    });
  });

  it('opens the detail of a column and filters on a frequent value (spec 2.3, 2.1 step 5)', async () => {
    const { user } = setUp();
    await openExample(user);
    await user.click(screen.getByRole('button', { name: 'ville' }));
    const panel = screen.getByRole('region', { name: 'Colonne « ville »' });
    expect(within(panel).getByText('Texte')).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: /Filtrer sur Lyon/ }));
    expect(await screen.findByText('4 lignes sur 32')).toBeInTheDocument();
    const pill = screen.getByRole('button', { name: 'Filtre ville : Lyon' });
    await user.click(pill);
    await user.click(screen.getByRole('menuitem', { name: 'Toutes sauf celles-ci' }));
    expect(await screen.findByText('28 lignes sur 32')).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Retirer le filtre ville : tout sauf Lyon' }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /^Retirer le filtre/ })).not.toBeInTheDocument();
    });
  });

  it('adds a filter from the form, and « Voir ces lignes » for empty cells (A7)', async () => {
    const { user } = setUp();
    await openExample(user);
    await user.click(screen.getByRole('button', { name: 'montant' }));
    const panel = screen.getByRole('region', { name: 'Colonne « montant »' });
    await user.selectOptions(within(panel).getByRole('combobox', { name: 'Condition' }), 'gt');
    await user.type(within(panel).getByRole('textbox', { name: 'Valeur' }), '1000');
    await user.click(within(panel).getByRole('button', { name: 'Ajouter le filtre' }));
    expect(await screen.findByText('3 lignes sur 32')).toBeInTheDocument();
    await user.click(
      within(panel).getAllByRole('button', { name: 'Voir ces lignes' })[0] as HTMLElement,
    );
    expect(
      await screen.findByRole('button', { name: 'Retirer le filtre montant : vide' }),
    ).toBeInTheDocument();
  });

  it('searches 250 ms after the last key, as a pill', async () => {
    const { user } = setUp();
    await openExample(user);
    await user.type(screen.getByRole('searchbox', { name: 'Chercher dans le tableau' }), 'VELIN');
    expect(
      await screen.findByRole('button', { name: 'Retirer le filtre Recherche : « VELIN »' }),
    ).toBeInTheDocument();
    expect(screen.getByText('3 lignes sur 32')).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Retirer le filtre Recherche : « VELIN »' }),
    );
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });

  it('moves in the grid with the keyboard and copies a cell (ARIA grid)', async () => {
    const { user } = setUp();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    await openExample(user);
    const first = await screen.findByText('1001');
    await user.click(first);
    const cell = first.closest('[role="gridcell"]');
    expect(cell).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toHaveTextContent('2026-03-03');
    await user.keyboard('{Control>}c{/Control}');
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('2026-03-03');
    });
    expect(screen.getByText(/B3 : 2026-03-03/)).toBeInTheDocument();
    await user.keyboard('{Control>}{End}{/Control}');
    expect(document.activeElement).toHaveTextContent('sesame@example.com');
    await user.keyboard('{Control>}{Home}{/Control}');
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toHaveAttribute('role', 'columnheader');
    await user.keyboard('{Enter}');
    expect(screen.getByRole('region', { name: 'Colonne « n° »' })).toBeInTheDocument();
    await user.keyboard(' ');
    await waitFor(() => {
      expect(screen.getByRole('columnheader', { name: /n°/ })).toHaveAttribute(
        'aria-sort',
        'ascending',
      );
    });
    await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
  });

  it('marks empty cells, spaces at the edge and values out of the type', async () => {
    const { user } = setUp();
    await openExample(user);
    expect(screen.getAllByText('vide').length).toBeGreaterThan(0);
    expect(screen.getAllByText('␠').length).toBeGreaterThan(0);
    expect(screen.getByText('15/03/2026').closest('[role="gridcell"]')).toHaveClass('is-odd');
    expect(screen.getByText('Date · 1 hors type')).toBeInTheDocument();
  });

  it('shows a trapped value as text, never as HTML', async () => {
    const { session } = setUp();
    await act(() => session.openText('nom,note\n<img src=x onerror=alert(1)>,‮evil\n', 'x.csv'));
    expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
  });

  it('goes to the line of a problem and to the rows of another (spec 2.4)', async () => {
    const { user } = setUp();
    await openExample(user);
    await user.click(screen.getByRole('tab', { name: /Vérifier/ }));
    expect(screen.getByText('Ligne trop courte')).toBeInTheDocument();
    expect(
      screen.getByText('Ligne 30 : 6 cellules au lieu de 7 (la dernière manque).'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Aller à la ligne 30' }));
    await waitFor(() => {
      expect(document.activeElement).toHaveAttribute('role', 'gridcell');
    });
    await user.click(screen.getByRole('tab', { name: /Vérifier/ }));
    await user.click(screen.getByRole('button', { name: 'Voir ces lignes' }));
    expect(
      await screen.findByRole('button', { name: /^Retirer le filtre Espaces/ }),
    ).toBeInTheDocument();
  });

  it('shows a card per column, sorted by empty cells for « missing » (spec 2.5)', async () => {
    const { user } = setUp({ slug: 'csv-missing' });
    await openExample(user).catch(() => undefined);
    const cards = await screen.findAllByRole('article');
    expect(cards).toHaveLength(7);
    expect(within(cards[0] as HTMLElement).getByRole('heading')).toHaveTextContent('e-mail');
    expect(within(cards[0] as HTMLElement).getByText('3 vides (9,4 %)')).toBeInTheDocument();
    await user.click(
      within(cards[0] as HTMLElement).getByRole('button', { name: 'Voir les vides' }),
    );
    expect(await screen.findByText('3 lignes sur 32')).toBeInTheDocument();
  });

  it('reads again with another delimiter (A2) and says when one column is found (A4)', async () => {
    const { user } = setUp();
    await openExample(user);
    const reading = screen.getByRole('region', { name: /Lecture/ });
    await user.selectOptions(within(reading).getByRole('combobox', { name: 'Séparateur' }), ',');
    expect(
      await screen.findByText('Une seule colonne trouvée. Choisis le séparateur dans Lecture.'),
    ).toBeInTheDocument();
    await user.selectOptions(
      within(reading).getByRole('combobox', { name: 'Séparateur' }),
      'other',
    );
    await user.type(within(reading).getByRole('textbox', { name: 'Caractère séparateur' }), ';');
    await waitFor(() => {
      expect(screen.queryByText(/Une seule colonne/)).not.toBeInTheDocument();
    });
    await user.click(
      within(reading).getByRole('checkbox', { name: 'La première ligne est l’en-tête' }),
    );
    expect(await screen.findByText('33 lignes × 7 colonnes')).toBeInTheDocument();
  });
});

describe('CsvWorkshop, saving', () => {
  it('saves as received with the very bytes of the example (spec 2.6)', async () => {
    const { user } = setUp();
    await openExample(user);
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }));
    expect(
      screen.getByRole('menuitem', {
        name: /Enregistrer en CSV, comme reçu, point-virgule, UTF-8, CRLF/,
      }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('menuitemcheckbox', { name: /Protéger les formules.*0 cellule/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('menuitemcheckbox', { name: /Seulement les 32 lignes affichées/ }),
    ).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('menuitem', { name: /Enregistrer en CSV/ }));
    const [bytes, name, type] = vi.mocked(saveFile).mock.calls[0] ?? [];
    expect(new TextDecoder().decode(bytes)).toBe(EXAMPLE_CSV);
    expect(name).toBe('commandes-exemple.csv');
    expect(type).toBe('text/csv;charset=utf-8');
  });

  it('saves the rows shown only, for Excel and as JSON', async () => {
    const { user } = setUp();
    await openExample(user);
    await user.type(screen.getByRole('searchbox'), 'Strasbourg');
    await screen.findByText('2 lignes sur 32');
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }));
    await user.click(
      screen.getByRole('menuitemcheckbox', { name: /Seulement les 2 lignes affichées/ }),
    );
    await user.click(screen.getByRole('menuitem', { name: /Pour Excel/ }));
    const excel = new TextDecoder('utf-8', { ignoreBOM: true }).decode(
      vi.mocked(saveFile).mock.calls[0]?.[0],
    );
    expect(excel.startsWith('\u{feff}n°;date')).toBe(true);
    expect(excel.split('\r\n')).toHaveLength(4);
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Enregistrer en JSON' }));
    const [json, name] = vi.mocked(saveFile).mock.calls[1] ?? [];
    expect(JSON.parse(new TextDecoder().decode(json))).toHaveLength(2);
    expect(name).toBe('commandes-exemple.json');
  });

  it('copies the table and hands it to the other tools (spec 2.7)', async () => {
    const { user } = setUp();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    await openExample(user);
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Copier le tableau' }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalled();
    });
    expect(String(writeText.mock.calls[0]?.at(0))).toContain('n°\tdate\t');
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }));
    await user.click(screen.getByRole('menuitem', { name: /Autre format/ }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/data/convert');
    });
    expect(csvToDataHandoff.take()).toBe(EXAMPLE_CSV);
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Ouvrir dans l’Atelier JSON' }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/data/json');
    });
    expect(JSON.parse(workshopHandoff.take() ?? '')).toHaveLength(32);
  });

  it('names what it saves after the file', () => {
    const summary = { name: 'ventes.tsv' } as Parameters<typeof outputName>[0];
    expect(outputName(summary, 'as-received', 'table')).toBe('ventes.tsv');
    expect(outputName(summary, 'excel-fr', 'table')).toBe('ventes.csv');
    expect(outputName(summary, 'json', 'table')).toBe('ventes.json');
    expect(outputName({ ...summary, name: undefined }, 'as-received', 'tableau')).toBe(
      'tableau.csv',
    );
    expect(outputName({ ...summary, name: 'notes' }, 'as-received', 'table')).toBe('notes.csv');
  });
});

describe('CsvWorkshop, phone', () => {
  it('keeps Save in the bottom bar and the panel in a drawer (spec 3, mobile)', async () => {
    narrowScreen();
    const { user } = setUp();
    await openExample(user);
    expect(screen.getByText('32 × 7')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Chercher' }));
    expect(screen.getByRole('searchbox')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'ville' }));
    const drawer = await screen.findByRole('dialog', { name: 'Actions' });
    expect(within(drawer).getByRole('region', { name: 'Colonne « ville »' })).toBeInTheDocument();
    fireEvent.keyDown(drawer, { key: 'Escape' });
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    expect(screen.getByRole('dialog', { name: 'Actions' })).toBeInTheDocument();
  });
});

describe('CsvWorkshop, review fixes', () => {
  it('moves the focus to the summary and says what opened (spec 2.1, step 4)', async () => {
    const { user } = setUp();
    await openExample(user);
    await waitFor(() => {
      expect(screen.getByLabelText('Résumé du tableau')).toHaveFocus();
    });
    expect(
      screen.getByText('commandes-exemple.csv ouvert, 32 lignes × 7 colonnes'),
    ).toBeInTheDocument();
  });

  it('gives the focus to the search when a filter is removed', async () => {
    const { user } = setUp();
    await openExample(user);
    await user.click(screen.getByRole('button', { name: '2 doublons' }));
    await user.click(screen.getByRole('button', { name: 'Retirer le filtre Lignes en double' }));
    expect(screen.getByRole('searchbox', { name: 'Chercher dans le tableau' })).toHaveFocus();
  });

  it('moves between the tabs with the arrows, one tab in the Tab order', async () => {
    const { user } = setUp();
    await openExample(user);
    const table = screen.getByRole('tab', { name: 'Tableau' });
    const check = screen.getByRole('tab', { name: 'Vérifier, 2 problèmes' });
    expect(table).toHaveAttribute('tabindex', '0');
    expect(check).toHaveAttribute('tabindex', '-1');
    table.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Colonnes', selected: true })).toHaveFocus();
    await user.keyboard('{End}');
    expect(check).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(table).toHaveFocus();
    await user.keyboard('{ArrowLeft}{Home}');
    expect(screen.getByRole('tab', { name: 'Tableau', selected: true })).toHaveFocus();
  });

  it('says the active cell in the status line without announcing it', async () => {
    const { user } = setUp();
    await openExample(user);
    await user.click(await screen.findByText('1001'));
    await user.keyboard('{ArrowRight}{ArrowDown}');
    const cell = await screen.findByText(/B3 : 2026-03-03/);
    expect(cell.closest('[role="status"]')).toBeNull();
    expect(
      screen.getByText('32 lignes sur 32 affichées').closest('[role="status"]'),
    ).not.toBeNull();
  });

  it('says « vide » for an empty cell in the status line', async () => {
    const { user, session } = setUp();
    await act(() => session.openText('a;b\n1;\n', 'x.csv'));
    await user.click(await screen.findByText('1'));
    await user.keyboard('{ArrowRight}');
    expect(await screen.findByText('B2 : vide')).toBeInTheDocument();
  });

  it('leaves Ctrl V to the grid, and says a table without rows is empty (E1)', async () => {
    const { user, session } = setUp();
    await openExample(user);
    const cell = (await screen.findByText('1001')).closest('[role="gridcell"]') as HTMLElement;
    act(() => {
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.assign(event, { clipboardData: { files: [], getData: () => 'x;y\n1;2\n' } });
      cell.dispatchEvent(event);
    });
    expect(screen.getByText('commandes-exemple.csv')).toBeInTheDocument();
    await act(() => session.openText('a;b\n', 'header.csv'));
    expect(await screen.findByText('Ce fichier est vide.')).toBeInTheDocument();
  });

  it('agrees the counts with their number', async () => {
    const { user } = setUp();
    await openExample(user);
    await user.type(screen.getByRole('searchbox', { name: 'Chercher dans le tableau' }), '1003');
    expect(await screen.findByText('1 ligne sur 32')).toBeInTheDocument();
    expect(screen.getByText('1 ligne sur 32 affichée')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }));
    expect(
      screen.getByRole('menuitemcheckbox', { name: /Seulement la ligne affichée/ }),
    ).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.clear(screen.getByRole('searchbox', { name: 'Chercher dans le tableau' }));
    await user.type(screen.getByRole('searchbox', { name: 'Chercher dans le tableau' }), 'zzz');
    expect(await screen.findByText('0 ligne sur 32')).toBeInTheDocument();
  });

  it('agrees the counts in English too', async () => {
    const { user } = setUp({ locale: 'en' });
    await user.click(screen.getByRole('button', { name: 'Try with an example' }));
    await screen.findByRole('grid', { name: 'Table' });
    await user.type(screen.getByRole('searchbox', { name: 'Search the table' }), '1003');
    expect(
      await screen.findByText('1 row of 32 shown', undefined, { timeout: 3_000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Number · 1 out of type')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Check, 2 problems' })).toBeInTheDocument();
  });

  it('shows a column as the mock-up does (spec 2.3, 2.5)', async () => {
    const { user } = setUp();
    await openExample(user);
    await user.click(screen.getByRole('button', { name: 'montant' }));
    const panel = screen.getByRole('region', { name: 'Colonne « montant »' });
    expect(within(panel).getByText('12,00')).toBeInTheDocument();
    expect(within(panel).queryByText(/lignes sur/)).not.toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Fermer la colonne' })).toBeInTheDocument();
    expect(screen.getByText('Lecture')).toBeInTheDocument();
    expect(
      screen.getByText('Point-virgule', { exact: false, selector: '.visually-hidden' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Tabulation' })).toBeInTheDocument();
    await user.click(
      within(panel).getAllByRole('button', { name: /Filtrer sur 56,00/ })[0] as HTMLElement,
    );
    await user.click(await screen.findByRole('button', { name: 'Filtre montant : 56,00' }));
    await user.click(screen.getByRole('menuitem', { name: 'Toutes sauf celles-ci' }));
    expect(
      await screen.findByRole('button', { name: 'Retirer le filtre montant : tout sauf 56,00' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Colonnes' }));
    const cards = screen.getAllByRole('article');
    expect(within(cards[0] as HTMLElement).getByText(/2 en double/)).toBeInTheDocument();
    expect(
      within(cards[1] as HTMLElement).getByText(/1 au format jj\/mm\/aaaa/),
    ).toBeInTheDocument();
  });

  it('names the save items with their hints, and keeps the guard choice', async () => {
    const { user, session } = setUp();
    await openExample(user);
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }));
    expect(
      screen.getByRole('menuitem', { name: /^Enregistrer en CSV, comme reçu, point-virgule/ }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('menuitemcheckbox', { name: /Protéger les formules/ }));
    await user.keyboard('{Escape}');
    await act(() => session.openText('a;b\n1;2\n', 'autre.csv'));
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }));
    expect(screen.getByRole('menuitemcheckbox', { name: /Protéger les formules/ })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('keeps the sentence of an alias for the empty screen only (A1)', async () => {
    const { user } = setUp({ slug: 'csv-validator' });
    await user.click(screen.getByRole('button', { name: 'Essayer avec un exemple' }));
    await screen.findByRole('tab', { name: /Vérifier/, selected: true });
    expect(screen.queryByText(/les guillemets jamais fermés/)).not.toBeInTheDocument();
  });
});
