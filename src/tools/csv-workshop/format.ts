import type { Locale } from '../../app/i18n/Locale';
import type { ProblemSummary, TableSummary } from '../../engines/csv/CsvWorkshop';
import type { ColumnProfile } from '../../engines/csv/profile/ColumnProfiler';
import type { TableFilter } from '../../engines/csv/query/TableQuery';
import type { CsvFailure } from '../../workers/csvWorkshopProtocol';
import { formatSize } from '../json-workshop/messages';
import type { CsvTexts } from './texts';

export function formatCount(count: number, locale: Locale): string {
  return new Intl.NumberFormat(locale).format(count);
}

/** A share as a percentage with one decimal at most: « 1,9 ». */
export function formatShare(part: number, whole: number, locale: Locale): string {
  const share = whole === 0 ? 0 : (100 * part) / whole;
  const digits = share > 0 && share < 0.1 ? 2 : 1;
  return new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(share);
}

/** A statistic of a column of numbers: two decimals at most, grouped. */
export function formatValue(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
}

/** A value of a column of numbers, with the decimals the column writes (« 12,00 »). */
export function formatColumnValue(value: number, decimals: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: Math.max(decimals, 2),
  }).format(value);
}

/** A date of a column of dates (times in milliseconds, read as UTC). */
export function formatDate(time: number, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(time),
  );
}

/** The letters of a column, as a spreadsheet names them: A, B… Z, AA. */
export function columnLetters(column: number): string {
  let letters = '';
  for (let rest = column + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    letters = String.fromCharCode(65 + ((rest - 1) % 26)) + letters;
  }
  return letters;
}

/** How a delimiter reads in a sentence: « ; », « tab ». */
export function delimiterShown(delimiter: string, t: CsvTexts): string {
  return delimiter === '\t' ? t.tab : delimiter;
}

/** The share of empty cells of the table, or nothing when it has none. */
export function emptyShare(summary: TableSummary, locale: Locale): string | undefined {
  if (summary.emptyCells === 0) return undefined;
  return formatShare(summary.emptyCells, summary.rows * summary.columns, locale);
}

/** The title of a problem of form, as in the Check list (spec § 2.4). */
export function problemTitle(problem: ProblemSummary, locale: Locale): string {
  const many = problem.count > 1;
  const count = formatCount(problem.count, locale);
  const fr = locale === 'fr';
  switch (problem.kind) {
    case 'unclosed-quote':
      return many
        ? fr
          ? `${count} guillemets jamais fermés`
          : `${count} quotes never closed`
        : fr
          ? 'Guillemet jamais fermé'
          : 'Quote never closed';
    case 'text-after-quote':
      return fr ? 'Texte après un guillemet fermant' : 'Text after a closing quote';
    case 'short-row':
      return many
        ? fr
          ? `${count} lignes trop courtes`
          : `${count} rows too short`
        : fr
          ? 'Ligne trop courte'
          : 'Row too short';
    case 'long-row':
      return many
        ? fr
          ? `${count} lignes trop longues`
          : `${count} rows too long`
        : fr
          ? 'Ligne trop longue'
          : 'Row too long';
    case 'empty-header':
      return many
        ? fr
          ? 'En-têtes vides'
          : 'Empty headers'
        : fr
          ? 'En-tête vide'
          : 'Empty header';
    case 'duplicate-header':
      return many
        ? fr
          ? 'En-têtes en double'
          : 'Repeated headers'
        : fr
          ? 'En-tête en double'
          : 'Repeated header';
    case 'empty-lines':
      return many
        ? fr
          ? `${count} lignes vides`
          : `${count} empty lines`
        : fr
          ? 'Ligne vide'
          : 'Empty line';
    case 'edge-spaces':
      return fr ? 'Espaces au bord d’une cellule' : 'Spaces at the start or end of a cell';
    case 'invisible':
      return fr ? 'Caractères invisibles' : 'Invisible characters';
    case 'mixed-line-endings':
      return fr ? 'Fins de ligne mélangées' : 'Mixed line breaks';
  }
}

function listed(items: readonly string[], locale: Locale): string {
  return new Intl.ListFormat(locale, { type: 'conjunction' }).format(items);
}

/** The line under the title of a problem: where it is and what it is. */
export function problemDetail(problem: ProblemSummary, locale: Locale): string {
  const fr = locale === 'fr';
  const line = formatCount(problem.first?.line ?? 0, locale);
  const count = formatCount(problem.count, locale);
  const rows = formatCount(problem.rowCount, locale);
  const many = problem.count > 1;
  switch (problem.kind) {
    case 'unclosed-quote':
      return fr
        ? `${many ? 'Le premier, ligne' : 'Ligne'} ${line} : la cellule va jusqu’à la fin de la ligne.`
        : `${many ? 'The first, line' : 'Line'} ${line}: the cell runs to the end of the line.`;
    case 'text-after-quote':
      return many
        ? fr
          ? `${count} cellules, la première ligne ${line}.`
          : `${count} cells, the first on line ${line}.`
        : fr
          ? `Ligne ${line}.`
          : `Line ${line}.`;
    case 'short-row':
    case 'long-row': {
      const found = problem.cells?.found ?? 0;
      const expected = problem.cells?.expected ?? 0;
      const cells = fr
        ? `${formatCount(found, locale)} cellules au lieu de ${formatCount(expected, locale)}`
        : `${formatCount(found, locale)} cells instead of ${formatCount(expected, locale)}`;
      const lead = many ? (fr ? 'La première, ligne' : 'The first, line') : fr ? 'Ligne' : 'Line';
      const missing = expected - found;
      const tail =
        problem.kind === 'short-row'
          ? missing === 1
            ? fr
              ? ' (la dernière manque)'
              : ' (the last one is missing)'
            : fr
              ? ` (les ${formatCount(missing, locale)} dernières manquent)`
              : ` (the last ${formatCount(missing, locale)} are missing)`
          : '';
      return `${lead} ${line}${fr ? ' :' : ':'} ${cells}${tail}.`;
    }
    case 'empty-header':
    case 'duplicate-header': {
      const columns = (problem.columns ?? []).map((column) =>
        problem.kind === 'empty-header'
          ? fr
            ? `colonne ${formatCount(column.column + 1, locale)} nommée « ${column.name} »`
            : `column ${formatCount(column.column + 1, locale)} named “${column.name}”`
          : fr
            ? `« ${column.original ?? ''} » renommée « ${column.name} »`
            : `“${column.original ?? ''}” renamed “${column.name}”`,
      );
      const text = listed(columns, locale);
      return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
    }
    case 'empty-lines':
      return many
        ? fr
          ? `La première, ligne ${line}.`
          : `The first, line ${line}.`
        : fr
          ? `Ligne ${line}.`
          : `Line ${line}.`;
    case 'edge-spaces': {
      const columns = (problem.columns ?? []).map(
        (column) => `${column.name} (${formatCount(column.count ?? 0, locale)})`,
      );
      return fr
        ? `${count} ${many ? 'cellules' : 'cellule'} : ${listed(columns, locale)}.`
        : `${count} ${many ? 'cells' : 'cell'}: ${listed(columns, locale)}.`;
    }
    case 'invisible':
      return fr
        ? `${count} ${many ? 'caractères' : 'caractère'} dans ${rows} ${problem.rowCount > 1 ? 'lignes' : 'ligne'}, la première ligne ${line}.`
        : `${count} ${many ? 'characters' : 'character'} in ${rows} ${problem.rowCount > 1 ? 'rows' : 'row'}, the first on line ${line}.`;
    case 'mixed-line-endings': {
      const endings = problem.lineEndings ?? { crlf: 0, lf: 0, cr: 0 };
      const parts = (
        [
          ['CRLF', endings.crlf],
          ['LF', endings.lf],
          ['CR', endings.cr],
        ] as const
      )
        .filter(([, value]) => value > 0)
        .map(([name, value]) => `${formatCount(value, locale)} ${fr ? 'en' : 'in'} ${name}`);
      return `${listed(parts, locale)}.`.replace(/^./, (first) => first.toUpperCase());
    }
  }
}

/** How a filter reads on its pill. */
export function filterLabel(
  filter: TableFilter,
  summary: TableSummary,
  t: CsvTexts,
  locale: Locale,
): string {
  let label: string;
  if (filter.kind === 'rows') {
    const problem = summary.problems.find((candidate) => candidate.kind === filter.set);
    label =
      filter.set === 'duplicates'
        ? t.pill.duplicates
        : problem === undefined
          ? filter.set
          : problemTitle(problem, locale);
  } else {
    const name = summary.names[filter.column] ?? '';
    switch (filter.operator) {
      case 'equals':
        label = t.pill.equals(name, filter.value === '' ? '·' : filter.value);
        break;
      case 'empty':
        label = t.pill.empty(name);
        break;
      case 'out-of-type':
        label = t.pill.outOfType(name);
        break;
      case 'edge-spaces':
        label = t.pill.edgeSpaces(name);
        break;
      default:
        label = t.pill.column(name, t.operators[filter.operator], filter.value);
    }
  }
  if (filter.invert === true && filter.kind === 'column' && filter.operator === 'equals') {
    // « montant : tout sauf 56,00 », as the mock-up writes it.
    return t.pill.notEquals(
      summary.names[filter.column] ?? '',
      filter.value === '' ? '·' : filter.value,
    );
  }
  return filter.invert === true ? t.pill.inverted(label) : label;
}

/** The sentence of a failure (spec § 2.1, E1 to E11). */
export function failureText(failure: CsvFailure, t: CsvTexts, locale: Locale): string {
  const f = t.failures;
  switch (failure.code) {
    case 'empty':
    case 'no-table':
      return f.empty;
    case 'too-large':
      return f.tooLarge(
        formatSize(failure.details.bytes ?? 0, locale),
        formatSize(failure.details.limit ?? 0, locale),
      );
    case 'too-many-cells':
      return f.tooManyCells(formatCount(failure.details.limit ?? 0, locale));
    case 'too-many-columns':
      return f.tooManyColumns(formatCount(failure.details.limit ?? 0, locale));
    case 'line-too-long':
      return f.lineTooLong(formatCount(failure.details.line ?? 0, locale));
    case 'not-text':
      return f.notText;
    case 'timeout':
      return f.timeout;
    case 'output-too-large':
      return f.outputTooLarge;
    case 'no-worker':
      return f.noWorker;
    case 'worker-failed':
    case 'superseded':
      return f.memory;
  }
}

/** The columns in the order the Columns tab shows them: by share of empty cells for « missing ». */
export function columnsInOrder(
  profiles: readonly ColumnProfile[],
  byEmpty: boolean,
): readonly ColumnProfile[] {
  if (!byEmpty) return profiles;
  return [...profiles].sort((a, b) => b.empty - a.empty || a.column - b.column);
}
