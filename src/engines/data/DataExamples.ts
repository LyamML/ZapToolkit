import type { DataFormatId } from './DataFormat';
import { DATA_FORMATS } from './DataFormat';

/** The languages of the page: keys stay in English, values follow the page (spec § 2.9). */
export type ExampleLanguage = 'en' | 'fr';

interface ExampleRow {
  readonly tool: string;
  readonly family: string;
  readonly url: string;
  readonly note: string;
}

const SITE = 'https://lyamml.fr';

/**
 * Tools of Zap, no personal data: an accent, a cell with a comma, an empty cell and a code
 * with leading zeros, which stays text.
 */
const ROWS: Readonly<Record<ExampleLanguage, readonly ExampleRow[]>> = {
  en: [
    { tool: 'Organize PDF', family: 'PDF', url: SITE, note: 'Merge, split, rotate' },
    { tool: 'Data formats', family: 'Data', url: SITE, note: '' },
    { tool: 'QR codes', family: 'Everyday', url: SITE, note: '007' },
    { tool: 'JSON workshop', family: 'Data', url: SITE, note: 'Café-proof' },
  ],
  fr: [
    { tool: 'Réorganiser PDF', family: 'PDF', url: SITE, note: 'Fusionner, découper, pivoter' },
    { tool: 'Formats de données', family: 'Données', url: SITE, note: '' },
    { tool: 'QR codes', family: 'Quotidien', url: SITE, note: '007' },
    { tool: 'Atelier JSON', family: 'Données', url: SITE, note: 'Par LyamML' },
  ],
};

const COMMENT: Readonly<Record<ExampleLanguage, string>> = {
  en: 'A few tools of Zap',
  fr: 'Quelques outils de Zap',
};

const TITLE: Readonly<Record<ExampleLanguage, string>> = {
  en: 'Tools of Zap',
  fr: 'Outils de Zap',
};

const COLUMNS = ['tool', 'family', 'url', 'note'] as const;

function delimitedCell(text: string, delimiter: string): string {
  return text.includes(delimiter) || text.includes('"') ? `"${text.replaceAll('"', '""')}"` : text;
}

function delimited(rows: readonly ExampleRow[], delimiter: string): string {
  const lines = [COLUMNS.join(delimiter)];
  for (const row of rows) {
    lines.push(COLUMNS.map((column) => delimitedCell(row[column], delimiter)).join(delimiter));
  }
  return `${lines.join('\n')}\n`;
}

function yamlScalar(text: string): string {
  return text === '' || /^\d+$/.test(text) || text.includes(', ') ? JSON.stringify(text) : text;
}

function yaml(rows: readonly ExampleRow[], language: ExampleLanguage): string {
  const lines = [`# ${COMMENT[language]}`];
  rows.forEach((row, index) => {
    lines.push(`- tool: ${yamlScalar(row.tool)}`);
    lines.push(`  family: ${yamlScalar(row.family)}`);
    // The first url is anchored, the others point to it.
    lines.push(index === 0 ? `  url: &site ${row.url}` : '  url: *site');
    lines.push(`  note: ${yamlScalar(row.note)}`);
  });
  return `${lines.join('\n')}\n`;
}

function xml(rows: readonly ExampleRow[], language: ExampleLanguage): string {
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', `<!-- ${COMMENT[language]} -->`];
  lines.push(`<tools site="${SITE}">`);
  for (const row of rows) {
    lines.push(`  <item family="${row.family}">`);
    lines.push(`    <tool>${row.tool}</tool>`);
    lines.push(row.note === '' ? '    <note/>' : `    <note>${row.note}</note>`);
    lines.push('  </item>');
  }
  lines.push('</tools>');
  return `${lines.join('\n')}\n`;
}

function toml(rows: readonly ExampleRow[], language: ExampleLanguage): string {
  const lines = [`# ${COMMENT[language]}`, `title = ${JSON.stringify(TITLE[language])}`, ''];
  lines.push('[site]', 'author = "LyamML"', `url = "${SITE}"`);
  for (const row of rows) {
    lines.push('', '[[tools]]');
    lines.push(`tool = ${JSON.stringify(row.tool)}`);
    lines.push(`family = ${JSON.stringify(row.family)}`);
    lines.push(`note = ${JSON.stringify(row.note)}`);
  }
  return `${lines.join('\n')}\n`;
}

function build(format: DataFormatId, language: ExampleLanguage): string {
  const rows = ROWS[language];
  switch (format) {
    case 'csv':
      return delimited(rows, ',');
    case 'tsv':
      return delimited(rows, '\t');
    case 'json':
      return `${JSON.stringify(rows, null, 2)}\n`;
    case 'jsonl':
      return rows.map((row) => `${JSON.stringify(row)}\n`).join('');
    case 'yaml':
      return yaml(rows, language);
    case 'xml':
      return xml(rows, language);
    case 'toml':
      return toml(rows, language);
  }
}

const EXAMPLES = new Map<string, string>(
  (['en', 'fr'] as const).flatMap((language) =>
    DATA_FORMATS.map((format) => [`${language}:${format}`, build(format, language)] as const),
  ),
);
const EXAMPLE_TEXTS = new Set(EXAMPLES.values());

/** The pre-filled examples of the page (spec § 2.9). */
export const DataExamples = {
  /** The example of a format, in the language of the page. */
  for(format: DataFormatId, language: ExampleLanguage): string {
    return EXAMPLES.get(`${language}:${format}`) ?? '';
  },

  /**
   * Whether a source is still an example, in any format or language: only then may the
   * page replace it when « De » changes (a text the user changed is never overwritten).
   */
  isExample(text: string): boolean {
    return EXAMPLE_TEXTS.has(text);
  },
};
