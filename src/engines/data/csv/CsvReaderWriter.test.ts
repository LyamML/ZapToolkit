import { printJson } from '../../json/JsonPrinter';
import { DataError } from '../DataError';
import { DATA_LIMITS } from '../DataLimits';
import {
  DEFAULT_READ_OPTIONS,
  DEFAULT_WRITE_OPTIONS,
  isExcelFr,
  withExcelFr,
  type DelimitedReadOptions,
  type DelimitedWriteOptions,
} from '../DataOptions';
import { JsonDataReader } from '../json/JsonDataReader';
import { CsvReader } from './CsvReader';
import { CsvWriter } from './CsvWriter';
import { timeLimit } from '../../../test-timing';

const READ = DEFAULT_READ_OPTIONS.csv;
const WRITE = DEFAULT_WRITE_OPTIONS.csv;

function readCsv(text: string, options: Partial<DelimitedReadOptions> = {}) {
  return new CsvReader().read(text, { ...READ, ...options });
}

function toJson(text: string, options: Partial<DelimitedReadOptions> = {}): string {
  return printJson(readCsv(text, options).tree);
}

function fromJson(json: string, options: Partial<DelimitedWriteOptions> = {}) {
  const { tree } = new JsonDataReader().read(json);
  return new CsvWriter().write(tree, { ...WRITE, ...options });
}

function failure(run: () => unknown): DataError {
  try {
    run();
  } catch (error) {
    if (error instanceof DataError) return error;
    throw error;
  }
  throw new Error('Expected a DataError');
}

describe('CsvReader', () => {
  it('reads rows keyed by the header, types guessed exactly (spec § 2.2)', () => {
    const result = readCsv(
      'id,code,price,ok,phone,big\n1,007,1.50,true,+33612345678,12345678901234567890',
    );
    expect(printJson(result.tree)).toBe(
      '[{"id":1,"code":"007","price":1.50,"ok":true,"phone":"+33612345678","big":"12345678901234567890"}]',
    );
    expect(result.losses).toEqual([
      { kind: 'type-guessed', count: 3, breakdown: { number: 2, boolean: 1 } },
    ]);
    expect(result.stats).toEqual({ rows: 1, columns: 6, delimiter: ',', delimiterDetected: true });
  });

  it('keeps every cell as text when guessing is off', () => {
    expect(toJson('a,b\n1,true', { guessTypes: false })).toBe('[{"a":"1","b":"true"}]');
  });

  it('turns empty cells into "", null, or nothing (D-065 § 3)', () => {
    expect(toJson('a,b\n,1')).toBe('[{"a":"","b":1}]');
    expect(toJson('a,b\n,1', { emptyCells: 'null' })).toBe('[{"a":null,"b":1}]');
    expect(toJson('a,b\n,1', { emptyCells: 'omit' })).toBe('[{"b":1}]');
  });

  it('removes the BOM and reads accents', () => {
    expect(toJson('\u{feff}nom\ndonnées')).toBe('[{"nom":"données"}]');
  });

  it('detects the delimiter and says so, or uses the one chosen', () => {
    expect(readCsv('a;b\n1;2').stats).toMatchObject({ delimiter: ';', delimiterDetected: true });
    expect(readCsv('a;b\n1;2', { delimiter: ',' }).stats).toMatchObject({
      delimiter: ',',
      delimiterDetected: false,
      columns: 1,
    });
    expect(readCsv('a\tb\n1\t2', DEFAULT_READ_OPTIONS.tsv).stats.delimiter).toBe('\t');
  });

  it('names columns column1, column2… without a header', () => {
    expect(toJson('1,2\n3,4', { header: false })).toBe(
      '[{"column1":1,"column2":2},{"column1":3,"column2":4}]',
    );
  });

  it('renames a repeated column and reports it (A8)', () => {
    const result = readCsv('a,a,a_2\n1,2,3');
    expect(printJson(result.tree)).toBe('[{"a":1,"a_3":2,"a_2":3}]');
    expect(result.losses).toContainEqual({
      kind: 'duplicate-key',
      count: 1,
      where: ['a_3'],
      items: ['a'],
    });
  });

  it('leaves out the missing cells of a short row and drops the extra ones of a long row', () => {
    const result = readCsv('a,b\n1\n2,3,4\n5,6');
    expect(printJson(result.tree)).toBe('[{"a":1},{"a":2,"b":3},{"a":5,"b":6}]');
    expect(result.losses).toContainEqual({ kind: 'ragged-row', count: 2, where: ['2', '3'] });
  });

  it('skips empty lines unless asked, and trims when asked', () => {
    expect(toJson('a\n\n1\n')).toBe('[{"a":1}]');
    expect(toJson('a\n\n1', { skipEmptyLines: false })).toBe('[{"a":""},{"a":1}]');
    expect(toJson('a , b\n 1 , x ', { trim: true })).toBe('[{"a":1,"b":"x"}]');
  });

  it('gives arrays of cells when asked', () => {
    const result = readCsv('a,b\n1,\n2', { shape: 'arrays' });
    expect(printJson(result.tree)).toBe('[["a","b"],[1,""],[2]]');
    expect(result.stats).toMatchObject({ rows: 3, columns: 2 });
    expect(toJson('a,\nb', { shape: 'arrays', emptyCells: 'omit' })).toBe('[["a",null],["b"]]');
  });

  it('nests a.b headers only when asked (question 7)', () => {
    expect(toJson('a.b,a.c,n°.client\n1,2,3')).toBe('[{"a.b":1,"a.c":2,"n°.client":3}]');
    expect(toJson('a.b,a.c,tags.0,tags.1\n1,2,x,y', { nestHeaders: true })).toBe(
      '[{"a":{"b":1,"c":2},"tags":["x","y"]}]',
    );
  });

  it('refuses nested headers that reach a prototype or collide', () => {
    expect(failure(() => readCsv('__proto__.x\n1', { nestHeaders: true })).details).toEqual({
      key: '__proto__.x',
    });
    expect(failure(() => readCsv('a,a.b\n1,2', { nestHeaders: true })).code).toBe(
      'header-conflict',
    );
    const deep = Array.from({ length: 130 }, () => 'k').join('.');
    expect(failure(() => readCsv(`${deep}\n1`, { nestHeaders: true })).code).toBe('too-deep');
  });

  it('keeps __proto__ as an ordinary column without nesting (spec § 5)', () => {
    expect(toJson('__proto__,constructor\n1,2')).toBe('[{"__proto__":1,"constructor":2}]');
    expect(({} as Record<string, unknown>)['x']).toBeUndefined();
  });

  it('gives an empty array for a header alone or nothing', () => {
    expect(toJson('a,b')).toBe('[]');
    expect(toJson('')).toBe('[]');
  });

  it('passes on the limits of the parser', () => {
    const reader = new CsvReader({ ...DATA_LIMITS, maxCells: 3 });
    expect(failure(() => reader.read('a,b\n1,2', READ)).code).toBe('too-many-cells');
  });

  it('detects when the delimiter given cannot be used', () => {
    expect(readCsv('a;b\n1;2', { delimiter: '"' }).stats).toMatchObject({
      delimiter: ';',
      delimiterDetected: true,
    });
  });
});

describe('CsvWriter', () => {
  it('writes an array of objects with a header, columns in order of appearance', () => {
    const result = fromJson('[{"a":1,"b":"x"},{"c":true,"a":null}]');
    expect(result.text).toBe('a,b,c\n1,x,\n,,true\n');
    expect(result.losses).toEqual([{ kind: 'null-as-empty', count: 1 }]);
    expect(result).toMatchObject({ rows: 2, columns: 3 });
  });

  it('quotes cells only when needed, or always', () => {
    expect(
      fromJson('[{"a":"x,y","b":"say \\"hi\\"","c":"l1\\nl2","d":" pad","e":"ok"}]').text,
    ).toBe('a,b,c,d,e\n"x,y","say ""hi""","l1\nl2"," pad",ok\n');
    expect(fromJson('[{"a":1,"b":""}]', { quote: 'always' }).text).toBe('"a","b"\n"1",""\n');
  });

  it('writes without header, with another delimiter, CRLF and a BOM', () => {
    expect(fromJson('[{"a":1,"b":"x;y"}]', { header: false, delimiter: ';' }).text).toBe(
      '1;"x;y"\n',
    );
    expect(fromJson('[{"a":1}]', { bom: true, lineEnding: 'crlf' }).text).toBe(
      '\u{feff}a\r\n1\r\n',
    );
    expect(fromJson('[{"a":"x\\ty"}]', DEFAULT_WRITE_OPTIONS.tsv).text).toBe('a\n"x\ty"\n');
  });

  it('applies « Pour Excel (FR) »: semicolon, BOM, CRLF (A4)', () => {
    const excel = withExcelFr(WRITE);
    expect(isExcelFr(excel)).toBe(true);
    expect(isExcelFr({ ...excel, delimiter: ',' })).toBe(false);
    expect(isExcelFr(WRITE)).toBe(false);
    expect(fromJson('[{"prix":"1,5"}]', excel).text).toBe('\u{feff}prix\r\n1,5\r\n');
  });

  it('neutralises formulas in texts only, and counts them (spec § 5)', () => {
    const json =
      '[{"a":"=cmd|\' /C calc\'!A0","b":"+1+1","c":"-2+3","d":"@SUM(1)","e":"\\t=1","f":-12,"g":"ok"}]';
    const result = fromJson(json);
    expect(result.text).toBe(
      "a,b,c,d,e,f,g\n'=cmd|' /C calc'!A0,'+1+1,'-2+3,'@SUM(1),'\t=1,-12,ok\n",
    );
    expect(result.losses).toEqual([{ kind: 'formula-neutralized', count: 5 }]);
    expect(fromJson(json, { formulaGuard: false }).losses).toEqual([]);
  });

  it('guards the header too', () => {
    expect(fromJson('[{"=x":1}]').text).toBe("'=x\n1\n");
  });

  it('flattens nested objects into a.b columns, and says so', () => {
    const result = fromJson('[{"a":{"b":1,"c":{"d":2}},"tags":["x","y"],"e":{},"f":[]}]');
    expect(result.text).toBe('a.b,a.c.d,tags.0,tags.1,e,f\n1,2,x,y,{},[]\n');
    expect(result.losses).toEqual([
      { kind: 'structure-flattened', count: 3, where: ['a', 'a.c', 'tags'] },
    ]);
  });

  it('writes an array of arrays without header, nested values as JSON text', () => {
    const result = fromJson('[["a","b"],[1,{"x":"\\u202e"}],[]]');
    expect(result.text).toBe('a,b\n1,"{""x"":""\\u202e""}"\n\n');
    expect(result.losses).toEqual([{ kind: 'structure-flattened', count: 1 }]);
    expect(result).toMatchObject({ rows: 3, columns: 2 });
  });

  it('writes plain values as one column, and one object as one row', () => {
    expect(fromJson('[1,"a",null]').text).toBe('value\n1\na\n\n');
    expect(fromJson('{"a":1,"b":false}').text).toBe('a,b\n1,false\n');
    expect(fromJson('[]').text).toBe('');
  });

  it('refuses what is not a table (E8)', () => {
    expect(failure(() => fromJson('"text"')).code).toBe('not-tabular');
    expect(failure(() => fromJson('[1,{"a":1}]')).code).toBe('not-tabular');
  });

  it('stops at the output limit (E13)', () => {
    const { tree } = new JsonDataReader().read('[{"a":"' + 'x'.repeat(100) + '"}]');
    const writer = new CsvWriter({ ...DATA_LIMITS, maxOutputBytes: 50 });
    expect(failure(() => writer.write(tree, WRITE)).code).toBe('output-too-large');
  });

  it('uses a comma when the delimiter cannot be used', () => {
    expect(fromJson('[{"a":1,"b":2}]', { delimiter: '\n' }).text).toBe('a,b\n1,2\n');
  });

  it('round-trips CSV → JSON → CSV (A2)', () => {
    const csv = 'tool,note,code\nZap,"a, b",007\nQR,,1.50\n';
    const { tree } = readCsv(csv);
    expect(new CsvWriter().write(tree, WRITE).text).toBe(csv);
  });
});

describe('CSV writing, review fixes', () => {
  it('refuses a sparse table past the cell limit before building it (spec E5)', () => {
    const items = Array.from({ length: 9_000 }, (_, index) => `{"k${String(index)}":1}`);
    const start = performance.now();
    expect(failure(() => fromJson(`[${items.join(',')}]`)).code).toBe('too-many-cells');
    expect(performance.now() - start).toBeLessThan(timeLimit(2_000));
  });

  it('refuses more columns than the limit, and wide arrays of arrays', () => {
    const writer = new CsvWriter({ ...DATA_LIMITS, maxColumns: 3, maxCells: 10 });
    const { tree } = new JsonDataReader().read('[{"a":1,"b":2,"c":3,"d":4}]');
    expect(failure(() => writer.write(tree, WRITE)).details).toEqual({ limit: 3 });
    const rows = new JsonDataReader().read('[[1,2],[1,2],[1,2],[1,2],[1,2,3]]').tree;
    expect(failure(() => writer.write(rows, WRITE)).code).toBe('too-many-cells');
  });

  it('keeps both values when a flattened key meets a dotted key', () => {
    const result = fromJson('[{"a.b":1,"a":{"b":2}}]');
    expect(result.text).toBe('a.b,a.b_2\n1,2\n');
    expect(result.losses).toContainEqual({
      kind: 'duplicate-key',
      count: 1,
      where: ['a.b_2'],
      items: ['a.b'],
    });
  });

  it('refuses a table with no column (spec E8)', () => {
    expect(failure(() => fromJson('{}')).code).toBe('not-tabular');
    expect(failure(() => fromJson('[{},{}]')).code).toBe('not-tabular');
    expect(failure(() => fromJson('[[],[]]')).code).toBe('not-tabular');
  });
});
