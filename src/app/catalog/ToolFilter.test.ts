import type { CatalogTool } from './Catalog';
import { ToolFilter, sortTools, type ToolMatch } from './ToolFilter';

function tool(
  id: string,
  en: string,
  fr: string,
  aliases: readonly string[],
  path?: string,
): CatalogTool {
  const base: CatalogTool = {
    id,
    name: { en, fr },
    summary: { en: `What ${en} does.`, fr: `Ce que fait ${fr}.` },
    icon: 'code',
    aliases,
  };
  return path === undefined ? base : { ...base, path };
}

const encoder = tool('encoder', 'Encoder ⇄ decoder', 'Encodeur ⇄ décodeur', [
  'base64',
  'base64-decode',
  'base32-encoder',
  'hex-encoder',
  'url-encoder',
]);
const bases = tool('number-bases', 'Number bases', 'Bases numériques', ['number-base-converter']);
const regex = tool('regex', 'Regex tester', 'Testeur regex', ['regex-tester'], '/dev/regex');
const json = {
  ...tool('json', 'JSON workshop', 'Atelier JSON', ['json-formatter']),
  summary: { en: 'Format and validate.', fr: 'Formater et valider.' },
};

const filter = new ToolFilter([encoder, bases, regex, json]);

function ids(matches: readonly ToolMatch[]): string[] {
  return matches.map((match) => match.tool.id);
}

describe('ToolFilter', () => {
  it('keeps every tool, in catalogue order, for a blank query', () => {
    expect(ids(filter.match('  ', 'fr'))).toEqual(['encoder', 'number-bases', 'regex', 'json']);
    expect(filter.match('', 'fr').every((match) => match.also.length === 0)).toBe(true);
  });

  it('finds a tool by its name in either language, whatever the language shown (D-042)', () => {
    expect(ids(filter.match('testeur', 'en'))).toEqual(['regex']);
    expect(ids(filter.match('TESTER', 'fr'))).toEqual(['regex']);
  });

  it('finds a tool by the sentence that describes it', () => {
    expect(ids(filter.match('valider', 'fr'))).toEqual(['json']);
    expect(ids(filter.match('validate', 'fr'))).toEqual(['json']);
  });

  it('finds a tool by its aliases, and names those that matched (D-032)', () => {
    const [match, ...others] = filter.match('base', 'fr');

    expect(match?.tool.id).toBe('encoder');
    expect(match?.also).toEqual(['base64', 'base64 decode', 'base32 encoder']);
    expect(ids(others)).toEqual(['number-bases']);
    expect(others[0]?.also).toEqual([]);
  });

  it('names at most three aliases', () => {
    const [match] = filter.match('encoder', 'fr');

    expect(match?.tool.id).toBe('encoder');
    // The French name "Encodeur" holds no "encoder": the English name comes first.
    expect(match?.also).toEqual(['Encoder ⇄ decoder', 'base32 encoder', 'hex encoder']);
  });

  it('names nothing more when the name or the sentence shown already matches', () => {
    expect(filter.match('encodeur', 'fr')[0]?.also).toEqual([]);
    expect(filter.match('numeriques', 'fr')[0]?.also).toEqual([]);
  });

  it('needs every word of the query', () => {
    expect(ids(filter.match('base 32', 'fr'))).toEqual(['encoder']);
    expect(ids(filter.match('base json', 'fr'))).toEqual([]);
  });
});

describe('sortTools', () => {
  const all = filter.match('', 'fr');

  it('puts built tools first, then keeps the catalogue order ("recommended")', () => {
    expect(ids(sortTools(all, 'recommended', 'fr', []))).toEqual([
      'regex',
      'encoder',
      'number-bases',
      'json',
    ]);
  });

  it('sorts by the name shown, in the alphabet of the language ("a-z")', () => {
    expect(ids(sortTools(all, 'a-z', 'fr'))).toEqual(['json', 'number-bases', 'encoder', 'regex']);
    expect(ids(sortTools(all, 'a-z', 'en'))).toEqual(['encoder', 'json', 'number-bases', 'regex']);
  });

  it('puts the tools used lately first, the last one used first ("recent")', () => {
    expect(ids(sortTools(all, 'recent', 'fr', ['json', 'unknown', 'encoder']))).toEqual([
      'json',
      'encoder',
      'regex',
      'number-bases',
    ]);
  });
});
