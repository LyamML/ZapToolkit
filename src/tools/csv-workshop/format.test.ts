import type { ProblemSummary, TableSummary } from '../../engines/csv/CsvWorkshop';
import type { ColumnProfile } from '../../engines/csv/profile/ColumnProfiler';
import {
  columnLetters,
  columnsInOrder,
  failureText,
  filterLabel,
  formatShare,
  problemDetail,
  problemTitle,
} from './format';
import { texts } from './texts';

const fr = texts.fr;
const en = texts.en;

function problem(rest: Partial<ProblemSummary> & Pick<ProblemSummary, 'kind'>): ProblemSummary {
  return { severity: 'error', count: 1, rowCount: 1, ...rest };
}

describe('format', () => {
  it('names columns as a spreadsheet does', () => {
    expect([0, 1, 25, 26, 27, 701, 702].map(columnLetters)).toEqual([
      'A',
      'B',
      'Z',
      'AA',
      'AB',
      'ZZ',
      'AAA',
    ]);
  });

  it('writes a share with one decimal, two below 0.1 %', () => {
    expect(formatShare(6, 248 * 7, 'fr')).toBe('0,3');
    expect(formatShare(1, 2_000, 'fr')).toBe('0,05');
    expect(formatShare(1, 3, 'en')).toBe('33.3');
    expect(formatShare(0, 0, 'en')).toBe('0');
  });

  it('says each problem of form with its line (spec 2.4)', () => {
    const short = problem({
      kind: 'short-row',
      first: { row: 129, line: 131, column: 6 },
      cells: { found: 6, expected: 7 },
    });
    expect(problemTitle(short, 'fr')).toBe('Ligne trop courte');
    expect(problemDetail(short, 'fr')).toBe(
      'Ligne 131 : 6 cellules au lieu de 7 (la dernière manque).',
    );
    expect(problemDetail({ ...short, cells: { found: 4, expected: 7 }, count: 2 }, 'en')).toBe(
      'The first, line 131: 4 cells instead of 7 (the last 3 are missing).',
    );
    expect(problemTitle({ ...short, count: 2 }, 'en')).toBe('2 rows too short');
    const long = problem({
      kind: 'long-row',
      first: { row: 1, line: 3, column: 6 },
      cells: { found: 9, expected: 7 },
    });
    expect(problemDetail(long, 'fr')).toBe('Ligne 3 : 9 cellules au lieu de 7.');
    expect(problemTitle({ ...long, count: 3 }, 'fr')).toBe('3 lignes trop longues');
    const headers = problem({
      kind: 'duplicate-header',
      columns: [{ column: 3, name: 'ville_2', original: 'ville' }],
    });
    expect(problemDetail(headers, 'fr')).toBe('« ville » renommée « ville_2 ».');
    expect(problemTitle({ ...headers, count: 2 }, 'en')).toBe('Repeated headers');
    const empty = problem({ kind: 'empty-header', columns: [{ column: 2, name: 'column3' }] });
    expect(problemDetail(empty, 'en')).toBe('Column 3 named “column3”.');
    expect(problemTitle(empty, 'fr')).toBe('En-tête vide');
    const spaces = problem({
      kind: 'edge-spaces',
      severity: 'warning',
      count: 5,
      columns: [
        { column: 3, name: 'ville', count: 4 },
        { column: 2, name: 'client', count: 1 },
      ],
    });
    expect(problemDetail(spaces, 'fr')).toBe('5 cellules : ville (4) et client (1).');
    expect(problemTitle(spaces, 'en')).toBe('Spaces at the start or end of a cell');
    const quote = problem({ kind: 'unclosed-quote', first: { row: 3, line: 5, column: 1 } });
    expect(problemTitle(quote, 'fr')).toBe('Guillemet jamais fermé');
    expect(problemDetail(quote, 'en')).toBe('Line 5: the cell runs to the end of the line.');
    expect(problemTitle({ ...quote, count: 2 }, 'en')).toBe('2 quotes never closed');
    const after = problem({ kind: 'text-after-quote', first: { row: 3, line: 5, column: 1 } });
    expect(problemDetail(after, 'fr')).toBe('Ligne 5.');
    expect(problemDetail({ ...after, count: 2 }, 'en')).toBe('2 cells, the first on line 5.');
    const lines = problem({
      kind: 'empty-lines',
      severity: 'warning',
      first: { row: 3, line: 5, column: 0 },
    });
    expect(problemTitle(lines, 'en')).toBe('Empty line');
    expect(problemDetail({ ...lines, count: 2 }, 'fr')).toBe('La première, ligne 5.');
    const invisible = problem({
      kind: 'invisible',
      count: 2,
      first: { row: 0, line: 2, column: 0 },
    });
    expect(problemDetail(invisible, 'en')).toBe('2 characters in 1 row, the first on line 2.');
    const endings = problem({
      kind: 'mixed-line-endings',
      severity: 'warning',
      lineEndings: { crlf: 3, lf: 1, cr: 0 },
    });
    expect(problemTitle(endings, 'fr')).toBe('Fins de ligne mélangées');
    expect(problemDetail(endings, 'fr')).toBe('3 en CRLF et 1 en LF.');
  });

  it('labels each filter as its pill (spec 2.3)', () => {
    const summary = {
      names: ['ville', 'montant'],
      problems: [problem({ kind: 'short-row' })],
    } as unknown as TableSummary;
    const column = (operator: Parameters<typeof filterLabel>[0] extends infer F ? F : never) =>
      filterLabel(operator, summary, fr, 'fr');
    expect(column({ kind: 'column', column: 0, operator: 'equals', value: 'Lyon' })).toBe(
      'ville : Lyon',
    );
    expect(column({ kind: 'column', column: 0, operator: 'equals', value: '' })).toBe('ville : ·');
    expect(column({ kind: 'column', column: 0, operator: 'empty', value: '' })).toBe(
      'ville : vide',
    );
    expect(column({ kind: 'column', column: 1, operator: 'out-of-type', value: '' })).toBe(
      'montant : hors type',
    );
    expect(column({ kind: 'column', column: 0, operator: 'edge-spaces', value: '' })).toBe(
      'ville : espaces au bord',
    );
    expect(column({ kind: 'column', column: 1, operator: 'gt', value: '100' })).toBe(
      'montant supérieur à 100',
    );
    expect(column({ kind: 'column', column: 1, operator: 'not-empty', value: '' })).toBe(
      'montant : n’est pas vide',
    );
    expect(column({ kind: 'rows', set: 'duplicates', invert: true })).toBe(
      'tout sauf Lignes en double',
    );
    expect(column({ kind: 'rows', set: 'short-row' })).toBe('Ligne trop courte');
    expect(column({ kind: 'rows', set: 'other' })).toBe('other');
  });

  it('says every failure (E1 to E11)', () => {
    expect(
      failureText(
        { code: 'too-large', details: { bytes: 62 * 1024 * 1024, limit: 50 * 1024 * 1024 } },
        fr,
        'fr',
      ),
    ).toBe('Ce fichier pèse 62 Mo : l’Atelier s’arrête à 50 Mo.');
    expect(failureText({ code: 'too-many-cells', details: { limit: 5_000_000 } }, en, 'en')).toBe(
      'This table goes past 5,000,000 cells.',
    );
    const codes = [
      { code: 'empty', details: {} },
      { code: 'no-table', details: {} },
      { code: 'too-many-columns', details: {} },
      { code: 'line-too-long', details: { line: 4 } },
      { code: 'not-text', details: {} },
      { code: 'timeout', details: {} },
      { code: 'output-too-large', details: {} },
      { code: 'no-worker' },
      { code: 'worker-failed' },
      { code: 'superseded' },
    ] as const;
    for (const failure of codes) expect(failureText(failure, fr, 'fr')).not.toBe('');
    expect(failureText({ code: 'too-large', details: {} }, en, 'en')).toContain('0 bytes');
  });

  it('orders the cards by empty cells for « missing »', () => {
    const profiles = [
      { column: 0, empty: 1 },
      { column: 1, empty: 5 },
      { column: 2, empty: 1 },
    ] as ColumnProfile[];
    expect(columnsInOrder(profiles, false)).toBe(profiles);
    expect(columnsInOrder(profiles, true).map((profile) => profile.column)).toEqual([1, 0, 2]);
  });
});
