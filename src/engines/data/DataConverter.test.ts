import {
  READER_LOADERS,
  DataConverter,
  type DataConvertRequest,
  type ReaderLoaders,
} from './DataConverter';
import { DataError } from './DataError';
import { DataExamples } from './DataExamples';
import { DATA_FORMATS, isPairAllowed, type DataFormatId } from './DataFormat';
import { DATA_LIMITS } from './DataLimits';
import {
  defaultTarget,
  DEFAULT_READ_OPTIONS,
  DEFAULT_WRITE_OPTIONS,
  type WriteTarget,
} from './DataOptions';

async function convert(request: DataConvertRequest, converter = new DataConverter()) {
  await converter.prepare(request);
  return converter.convert(request);
}

async function failure(run: () => Promise<unknown>): Promise<DataError> {
  try {
    await run();
  } catch (error) {
    if (error instanceof DataError) return error;
    throw error;
  }
  throw new Error('Expected a DataError');
}

const request = (
  text: string,
  from: DataFormatId | 'auto',
  to: DataFormatId,
): DataConvertRequest => ({
  text,
  from,
  to: defaultTarget(to) as WriteTarget,
});

describe('DataConverter', () => {
  it('converts the example of the page, CSV to JSON (spec § 2.1)', async () => {
    const result = await convert(request(DataExamples.for('csv', 'fr'), 'auto', 'json'));
    expect(result.from).toBe('csv');
    expect(result.detected).toBe(true);
    expect(JSON.parse(result.text)).toEqual([
      {
        tool: 'Réorganiser PDF',
        family: 'PDF',
        url: 'https://lyamml.fr',
        note: 'Fusionner, découper, pivoter',
      },
      { tool: 'Formats de données', family: 'Données', url: 'https://lyamml.fr', note: '' },
      { tool: 'QR codes', family: 'Quotidien', url: 'https://lyamml.fr', note: '007' },
      { tool: 'Atelier JSON', family: 'Données', url: 'https://lyamml.fr', note: 'Par LyamML' },
    ]);
    expect(result.stats).toEqual({
      rows: 4,
      columns: 4,
      delimiter: ',',
      delimiterDetected: true,
      depth: 2,
    });
    expect(result.losses).toEqual([]);
  });

  it('gives the rows and columns of a CSV target, and the losses of both sides', async () => {
    const result = await convert(request('a:\n  b: 1\nc: null\n', 'yaml', 'csv'));
    expect(result.text).toBe('a.b,c\n1,\n');
    expect(result.output).toEqual({ rows: 1, columns: 2 });
    expect(result.detected).toBe(false);
    expect(result.losses.map((loss) => loss.kind)).toEqual([
      'structure-flattened',
      'null-as-empty',
    ]);
  });

  it('merges the losses of reading and writing of one kind', async () => {
    const result = await convert(request('# a\nx: 1 # b\n', 'yaml', 'toml'));
    expect(result.losses).toEqual([{ kind: 'comments-dropped', count: 2 }]);
  });

  it('only writes again when the reading has not changed (spec § 2.1, step 4)', async () => {
    let reads = 0;
    const loaders: ReaderLoaders = {
      ...READER_LOADERS,
      json: async (limits) => {
        const reader = await READER_LOADERS.json(limits);
        return {
          read: (text, options) => {
            reads += 1;
            return reader.read(text, options);
          },
        };
      },
    };
    const converter = new DataConverter(DATA_LIMITS, loaders);
    await convert(request('{"a":1}', 'json', 'yaml'), converter);
    expect((await convert(request('{"a":1}', 'json', 'toml'), converter)).text).toBe('a = 1\n');
    expect(reads).toBe(1);
    await convert(request('{"a":2}', 'json', 'toml'), converter);
    expect(reads).toBe(2);
  });

  it('reads with the settings of the source', async () => {
    const result = await convert({
      ...request('<a><b>1</b></a>', 'xml', 'json'),
      read: { xml: { ...DEFAULT_READ_OPTIONS.xml, alwaysArray: true, guessTypes: true } },
    });
    expect(JSON.parse(result.text)).toEqual({ a: { b: [1] } });
  });

  it('changes the delimiter of a CSV, the one same-format pair (A3)', async () => {
    const result = await convert({
      ...request('a,b\n1,2\n', 'csv', 'csv'),
      to: { format: 'csv', options: { ...DEFAULT_WRITE_OPTIONS.csv, delimiter: ';' } },
    });
    expect(result.text).toBe('a;b\n1;2\n');
    expect((await convert(request('a,b\n1,2\n', 'csv', 'tsv'))).text).toBe('a\tb\n1\t2\n');
  });

  it('refuses an empty text, an unknown format and the same format', async () => {
    expect((await failure(() => convert(request(' \n', 'auto', 'json')))).code).toBe('empty');
    expect((await failure(() => convert(request('just words', 'auto', 'json')))).code).toBe(
      'unknown-format',
    );
    expect((await failure(() => convert(request('{}', 'json', 'json')))).code).toBe('same-format');
  });

  it('checks the size before reading, by format (E3)', async () => {
    const converter = new DataConverter({ ...DATA_LIMITS, maxBytes: 20, maxBytesRich: 10 });
    expect(
      (await failure(() => convert(request(`"${'é'.repeat(10)}"`, 'json', 'yaml'), converter)))
        .details,
    ).toEqual({
      bytes: 22,
      limit: 20,
    });
    const yaml = 'a: 0123456789\n';
    expect(
      (
        await failure(() =>
          convert(
            request(yaml, 'auto', 'json'),
            new DataConverter({ ...DATA_LIMITS, maxBytesRich: 10 }),
          ),
        )
      ).details,
    ).toEqual({ bytes: 14, limit: 10 });
  });

  it('says so when a reader cannot be loaded, or was not', async () => {
    const converter = new DataConverter(DATA_LIMITS, {
      ...READER_LOADERS,
      yaml: () => Promise.reject(new Error('offline')),
    });
    expect((await failure(() => convert(request('a: 1', 'yaml', 'json'), converter))).code).toBe(
      'reader-unavailable',
    );
    expect(() => new DataConverter().convert(request('a = 1', 'toml', 'json'))).toThrow(DataError);
  });

  it('does not keep a failed reading in place of the last good one', async () => {
    const converter = new DataConverter();
    await convert(request('{"a":1}', 'json', 'yaml'), converter);
    await expect(convert(request('{"a":', 'json', 'yaml'), converter)).rejects.toThrow(DataError);
    expect((await convert(request('{"a":1}', 'json', 'yaml'), converter)).text).toBe('a: 1\n');
  });
});

describe('DataConverter, every pair (spec § 7)', () => {
  /** What a target may refuse for a given example, by design (E8). */
  const REFUSALS: Partial<Record<DataFormatId, string>> = { toml: 'toml-root' };

  for (const from of DATA_FORMATS) {
    for (const to of DATA_FORMATS) {
      if (!isPairAllowed(from, to)) continue;
      it(`${from} → ${to}: the output reads back`, async () => {
        const source = DataExamples.for(from, 'en');
        let result;
        try {
          result = await convert(request(source, from, to));
        } catch (error) {
          expect(error).toBeInstanceOf(DataError);
          expect((error as DataError).code).toBe(REFUSALS[to]);
          return;
        }
        expect(result.text).not.toBe('');
        const back = await convert(request(result.text, to, to === 'json' ? 'yaml' : 'json'));
        expect(back.text).not.toBe('');
      });
    }
  }
});

describe('DataConverter, security (spec § 5)', () => {
  const PROTO: Readonly<Record<DataFormatId, string>> = {
    csv: '__proto__,constructor\n1,2\n',
    tsv: '__proto__\tconstructor\n1\t2\n',
    json: '{"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":1}}}',
    jsonl: '{"__proto__":{"polluted":1}}\n{"constructor":2}\n',
    yaml: '__proto__:\n  polluted: 1\nconstructor:\n  prototype:\n    polluted: 1\n',
    xml: '<r><__proto__><polluted>1</polluted></__proto__></r>',
    toml: '[__proto__]\npolluted = 1\n',
  };

  for (const from of DATA_FORMATS) {
    it(`${from}: __proto__ stays an ordinary key, nothing is polluted`, async () => {
      for (const to of DATA_FORMATS) {
        if (!isPairAllowed(from, to)) continue;
        try {
          const result = await convert(request(PROTO[from], from, to));
          expect(result.text).toContain('__proto__');
        } catch (error) {
          expect(error).toBeInstanceOf(DataError);
        }
      }
      expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
      expect(Object.prototype).not.toHaveProperty('polluted');
    });
  }

  const BIG = '12345678901234567890';
  const BIG_SOURCES: Readonly<Record<DataFormatId, string>> = {
    csv: `n\n${BIG}\n`,
    tsv: `n\n${BIG}\n`,
    json: `{"n":${BIG}}`,
    jsonl: `{"n":${BIG}}\n`,
    yaml: `n: ${BIG}\n`,
    xml: `<n>${BIG}</n>`,
    toml: `n = ${BIG}\n`,
  };

  for (const from of DATA_FORMATS) {
    it(`${from}: a 20-digit integer stays exact`, async () => {
      for (const to of DATA_FORMATS) {
        if (!isPairAllowed(from, to)) continue;
        try {
          expect((await convert(request(BIG_SOURCES[from], from, to))).text).toContain(BIG);
        } catch (error) {
          // Only TOML cannot write past 64 bits, and says so (E9), when its root is an object.
          expect(to).toBe('toml');
          const { code, details } = error as DataError;
          expect(code === 'toml-root' || details.unrepresentable === 'integer-range').toBe(true);
        }
      }
    });
  }

  it('shows markup as text in every output, never runs it', async () => {
    const result = await convert(request('{"a":"<script>alert(1)</script>"}', 'json', 'xml'));
    expect(result.text).toContain('&lt;script&gt;');
  });
});
