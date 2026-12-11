import { DATA_FORMATS } from './DataFormat';
import { DataExamples } from './DataExamples';
import { detectFormat } from './FormatDetector';

const format = (text: string, fileName?: string) => detectFormat(text, fileName)?.format;

describe('detectFormat (spec § 2.5)', () => {
  it('finds each format in the order of the spec', () => {
    expect(format('<?xml version="1.0"?><a/>')).toBe('xml');
    expect(format('\u{feff}  <root><a>1</a></root>')).toBe('xml');
    expect(format('<!-- c --><a/>')).toBe('xml');
    expect(format('{"a": 1}')).toBe('json');
    expect(format('[1, 2]\n')).toBe('json');
    expect(format('{"a":1}\n{"a":2}\n\n[3]\n')).toBe('jsonl');
    expect(format('title = "Zap"\n[owner]\nname = "x"\n')).toBe('toml');
    expect(format('# c\n[[tools]]\nid = 1\n')).toBe('toml');
    expect(format('a.b = 1\n"c d" = 2\n')).toBe('toml');
    expect(format('---\na: 1\n')).toBe('yaml');
    expect(format('# config\nname: Zap\nurl: https://lyamml.fr\n')).toBe('yaml');
    expect(format('- a\n- b\n')).toBe('yaml');
    expect(format('"quoted key": 1\n')).toBe('yaml');
    expect(format('a,b\n1,2\n')).toBe('csv');
    expect(format('a;b;c\n1;2;3\n')).toBe('csv');
    expect(format('a\tb\n1\t2\n')).toBe('tsv');
  });

  it('says nothing when no check passes', () => {
    expect(detectFormat('')).toBeUndefined();
    expect(detectFormat('   \n ')).toBeUndefined();
    expect(detectFormat('just some words')).toBeUndefined();
    expect(detectFormat('a,b\n1,2,3\n')).toBeUndefined();
  });

  it('keeps a broken JSON as JSON, so that the reader shows the fault', () => {
    expect(format('{"a": 1,')).toBe('json');
    expect(format('[1, 2\n')).toBe('json');
  });

  it('reads a TOML that starts with a table as TOML, not JSON', () => {
    expect(format('[server]\nport = 8080\n')).toBe('toml');
  });

  it('lets the extension settle a doubt, when the text could be of its format', () => {
    expect(detectFormat('a: 1\n', 'config.yml')).toEqual({ format: 'yaml', byExtension: true });
    expect(format('{"a": 1}', 'flow.yaml')).toBe('yaml');
    expect(format('{"a":1}\n', 'one.jsonl')).toBe('jsonl');
    expect(format('[x]\n', 'a.toml')).toBe('toml');
    expect(format('single line', 'a.csv')).toBe('csv');
    expect(format('a\tb', 'a.tsv')).toBe('tsv');
    expect(format('<a/>', 'a.xml')).toBe('xml');
    expect(format('<a/>', 'a.csv')).toBe('xml');
    expect(format('{"a":1}', 'a.toml')).toBe('json');
    expect(format('a: 1', 'a.xml')).toBe('yaml');
    expect(format('a,b\n1,2\n', 'a.txt')).toBe('csv');
  });

  it('looks at the first 64 KB only, a cut line set aside', () => {
    const lines = Array.from(
      { length: 5000 },
      (_, index) => `{"id":${String(index)},"name":"tool ${String(index)}"}`,
    );
    expect(format(lines.join('\n'))).toBe('jsonl');
    const array = `[${Array.from({ length: 5000 }, (_, index) => `{"id":${String(index)}}`).join(',\n')}]`;
    expect(format(array)).toBe('json');
  });

  it('recognises every example of the page', () => {
    for (const id of DATA_FORMATS) {
      for (const language of ['en', 'fr'] as const) {
        expect(format(DataExamples.for(id, language))).toBe(id);
      }
    }
  });

  it('prefers a regular table to YAML or TOML (review)', () => {
    expect(format('name,note\nZap,"ratio: 2"\nQR,x\n')).toBe('csv');
    expect(format('time: start,end\n1,2\n3,4\n')).toBe('csv');
    expect(format('a=1,b=2\nc=3,d=4\n')).toBe('csv');
    expect(format('key: value\nother: thing\n')).toBe('yaml');
    expect(format('a = 1\nb = 2\n')).toBe('toml');
  });

  it('does not take an INI file for TOML', () => {
    expect(format('[server]\nhost=localhost\nport=8080\n')).not.toBe('toml');
    expect(format('[server]\nname=My Server\n')).not.toBe('toml');
    expect(format('[server]\nhost = "localhost"\nport = 8080\n')).toBe('toml');
    expect(format('[[items]]\n')).not.toBe('toml');
    expect(format('[section]\nkey=value\nother=1')).not.toBe('yaml');
    expect(format('[s]\nk=v')).not.toBe('yaml');
  });

  it('reads flow YAML that JSON cannot read as YAML', () => {
    expect(format('{a: 1, b: [x, y]}')).toBe('yaml');
    expect(format('[a, b]\n')).toBe('yaml');
    expect(format('{"a": 1}')).toBe('json');
  });
});
