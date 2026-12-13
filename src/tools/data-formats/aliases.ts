import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { isDataFormat, isPairAllowed, type DataFormatId } from '../../engines/data/DataFormat';
import { DEFAULT_WRITE_OPTIONS, type WriteOptionsByFormat } from '../../engines/data/DataOptions';

/**
 * What an alias chooses: « De » and « Vers », as `from:to`. `csv:csv` is the delimiter
 * converter (spec 1, A3): the example comes out with a semicolon.
 */
export type DataPreset = `${DataFormatId}:${DataFormatId}`;

/** An alias whose preset is a direction: a typo does not build. */
export type DataAlias = ToolAlias & { readonly preset: DataPreset };

export interface DataDirection {
  readonly from: DataFormatId;
  readonly to: DataFormatId;
}

/** The direction of a preset; an unknown or impossible one gives nothing. */
export function presetOf(preset: string | undefined): DataDirection | undefined {
  const [from, to] = (preset ?? '').split(':');
  if (!isDataFormat(from) || !isDataFormat(to) || !isPairAllowed(from, to)) return undefined;
  return { from, to };
}

/** The settings an alias presets on top of the defaults: the delimiter converter writes `;`. */
export function presetWrite(preset: string | undefined): Partial<WriteOptionsByFormat> | undefined {
  return preset === 'csv:csv'
    ? { csv: { ...DEFAULT_WRITE_OPTIONS.csv, delimiter: ';' } }
    : undefined;
}

/**
 * The entry points (spec 1, D-065): one page, the alias only chooses the two formats. The
 * address never carries the text. The pairs without an address are reached by the lists.
 */
export const DATA_ALIASES = [
  {
    slug: 'data-formats',
    path: '/data/convert',
    title: { en: 'Data formats', fr: 'Formats de données' },
    description: {
      en: 'Change CSV, TSV, JSON, YAML, XML or TOML into another of these formats.',
      fr: 'Change du CSV, TSV, JSON, YAML, XML ou TOML en un autre de ces formats.',
    },
    preset: 'csv:json',
  },
  {
    slug: 'csv-to-json',
    path: '/data/convert/csv-to-json',
    title: { en: 'CSV to JSON', fr: 'CSV en JSON' },
    description: {
      en: 'Turn a CSV table into JSON, leading zeros and long numbers kept.',
      fr: 'Change un tableau CSV en JSON, zéros de tête et grands nombres gardés.',
    },
    preset: 'csv:json',
  },
  {
    slug: 'json-to-csv',
    path: '/data/convert/json-to-csv',
    title: { en: 'JSON to CSV', fr: 'JSON en CSV' },
    description: {
      en: 'Turn a JSON array into a CSV table, ready for Excel.',
      fr: 'Change un tableau JSON en tableau CSV, prêt pour Excel.',
    },
    preset: 'json:csv',
  },
  {
    slug: 'yaml-to-json',
    path: '/data/convert/yaml-to-json',
    title: { en: 'YAML to JSON', fr: 'YAML en JSON' },
    description: {
      en: 'Turn a YAML file into JSON, aliases expanded.',
      fr: 'Change un YAML en JSON, alias développés.',
    },
    preset: 'yaml:json',
  },
  {
    slug: 'json-to-yaml',
    path: '/data/convert/json-to-yaml',
    title: { en: 'JSON to YAML', fr: 'JSON en YAML' },
    description: {
      en: 'Write a JSON document as YAML.',
      fr: 'Écris un JSON en YAML.',
    },
    preset: 'json:yaml',
  },
  {
    slug: 'csv-to-tsv',
    path: '/data/convert/csv-to-tsv',
    title: { en: 'CSV to TSV', fr: 'CSV en TSV' },
    description: {
      en: 'Change the separator of a CSV into tabs.',
      fr: 'Change le séparateur d’un CSV en tabulations.',
    },
    preset: 'csv:tsv',
  },
  {
    slug: 'tsv-to-csv',
    path: '/data/convert/tsv-to-csv',
    title: { en: 'TSV to CSV', fr: 'TSV en CSV' },
    description: {
      en: 'Change the tabs of a TSV into the separator of a CSV.',
      fr: 'Change les tabulations d’un TSV en séparateur de CSV.',
    },
    preset: 'tsv:csv',
  },
  {
    slug: 'csv-delimiter-converter',
    path: '/data/convert/csv-delimiter',
    title: { en: 'CSV delimiter converter', fr: 'Changer le séparateur d’un CSV' },
    description: {
      en: 'Switch a CSV between comma, semicolon, tab and bar.',
      fr: 'Passe un CSV de la virgule au point-virgule, à la tabulation ou à la barre.',
    },
    preset: 'csv:csv',
  },
  {
    slug: 'csv-formatter',
    path: '/data/convert/csv-format',
    title: { en: 'CSV formatter', fr: 'Mettre en forme un CSV' },
    description: {
      en: 'Change the delimiter, the quotes and the line breaks of a CSV.',
      fr: 'Change le séparateur, les guillemets et les fins de ligne d’un CSV.',
    },
    preset: 'csv:csv',
  },
  {
    slug: 'xml-to-json',
    path: '/data/convert/xml-to-json',
    title: { en: 'XML to JSON', fr: 'XML en JSON' },
    description: {
      en: 'Turn an XML document into JSON, attributes kept as @name.',
      fr: 'Change un XML en JSON, attributs gardés en @nom.',
    },
    preset: 'xml:json',
  },
  {
    slug: 'json-to-xml',
    path: '/data/convert/json-to-xml',
    title: { en: 'JSON to XML', fr: 'JSON en XML' },
    description: {
      en: 'Write a JSON document as XML.',
      fr: 'Écris un JSON en XML.',
    },
    preset: 'json:xml',
  },
  {
    slug: 'toml-to-json',
    path: '/data/convert/toml-to-json',
    title: { en: 'TOML to JSON', fr: 'TOML en JSON' },
    description: {
      en: 'Turn a TOML file into JSON, dates kept as text.',
      fr: 'Change un TOML en JSON, dates gardées en texte.',
    },
    preset: 'toml:json',
  },
  {
    slug: 'json-to-toml',
    path: '/data/convert/json-to-toml',
    title: { en: 'JSON to TOML', fr: 'JSON en TOML' },
    description: {
      en: 'Write a JSON object as TOML.',
      fr: 'Écris un objet JSON en TOML.',
    },
    preset: 'json:toml',
  },
  {
    slug: 'json-to-jsonl',
    path: '/data/convert/json-to-jsonl',
    title: { en: 'JSON to JSON Lines', fr: 'JSON en JSON Lines' },
    description: {
      en: 'Write the items of a JSON array one per line.',
      fr: 'Écris les éléments d’un tableau JSON, un par ligne.',
    },
    preset: 'json:jsonl',
  },
  {
    slug: 'jsonl-to-json',
    path: '/data/convert/jsonl-to-json',
    title: { en: 'JSON Lines to JSON', fr: 'JSON Lines en JSON' },
    description: {
      en: 'Gather the lines of a JSON Lines file in one JSON array.',
      fr: 'Réunis les lignes d’un JSON Lines en un seul tableau JSON.',
    },
    preset: 'jsonl:json',
  },
] as const satisfies readonly DataAlias[];
