import { EncodingEngine } from './EncodingEngine';
import { DEFAULT_OPTIONS, type CodecId, type CodecRequest } from './EncodingTypes';
import { timeLimit } from '../../test-timing';

/*
 * 10 MB inputs, the largest the page takes (spec § 7: 5 s at most). The budget is wide (3 s,
 * times the margin of the run: src/test-timing.ts) so a busy machine does not fail the test;
 * the aim is well under 2 s.
 */
const MB = 1024 * 1024;
const BUDGET = 3000;
const engine = new EncodingEngine();

function sized(unit: string, bytes = 9.5 * MB): string {
  return unit.repeat(Math.floor(bytes / unit.length));
}

function timed(request: CodecRequest): { kind: string; ms: number } {
  const started = performance.now();
  const result = engine.run(request);
  return { kind: result.kind, ms: performance.now() - started };
}

function decode(codec: CodecId, text: string, target: 'text' | 'file' = 'text') {
  return timed({
    codec,
    direction: 'decode',
    input: { kind: 'text', text },
    options: DEFAULT_OPTIONS[codec],
    target,
  });
}

function encode(codec: CodecId, text: string) {
  return timed({
    codec,
    direction: 'encode',
    input: { kind: 'text', text },
    options: DEFAULT_OPTIONS[codec],
    target: 'text',
  });
}

const accented = sized('Café crème à 2 € ✓ <b>&amp;</b> ', 3 * MB);

describe('10 MB inputs stay well under the time limit', () => {
  beforeAll(async () => {
    await engine.prepare({
      codec: 'html',
      direction: 'decode',
      input: { kind: 'text', text: '' },
      options: DEFAULT_OPTIONS.html,
      target: 'text',
    });
  });

  it.each([
    ['hexadecimal', 'hex', sized('43 61 66 c3 a9 ')],
    ['binary', 'binary', sized('01000011 01100001 ')],
    ['decimal', 'decimal', sized('67 97 102 ')],
    ['code points', 'code-points', sized('U+0043 U+00E9 ')],
    ['\\x escapes', 'escapes', sized('\\x41')],
    ['\\u escapes', 'escapes', sized('\\u00e9A')],
    ['URL', 'url', sized('caf%C3%A9+cr%C3%A8me ')],
    ['HTML entities', 'html', sized('&eacute;&amp;&lt;b&gt;&#233; x &foo; ')],
    ['Base64', 'base64', sized('Q2Fmw6kgY3LDqG1l')],
    ['Base64 in lines', 'base64', sized('Q2Fmw6kgY3LDqG1l\n')],
    ['Base32', 'base32', sized('INQWMZ5JEBRXFQ5I')],
  ] as const)(
    'decodes %s',
    (_, codec, text) => {
      const { kind, ms } = decode(codec, text);
      expect(kind).not.toBe('fault');
      expect(ms).toBeLessThan(timeLimit(BUDGET));
    },
    60_000,
  );

  it('shows 7 MB of bytes that are not UTF-8 in hexadecimal', () => {
    const { kind, ms } = decode('base64', sized('//79'));
    expect(kind).toBe('not-utf8');
    expect(ms).toBeLessThan(timeLimit(BUDGET));
  }, 60_000);

  it('reads a data URI in percent coding', () => {
    const { kind, ms } = decode('base64', `data:text/plain,${sized('%41b')}`, 'file');
    expect(kind).toBe('file');
    expect(ms).toBeLessThan(timeLimit(BUDGET));
  }, 60_000);

  it.each(['hex', 'decimal', 'code-points', 'escapes', 'url', 'html', 'base32', 'base64'] as const)(
    'encodes %s',
    (codec) => {
      const { kind, ms } = encode(codec, accented);
      expect(kind).toBe('text');
      expect(ms).toBeLessThan(timeLimit(BUDGET));
    },
    60_000,
  );

  it('writes every character past ASCII as an entity', () => {
    const started = performance.now();
    const result = engine.run({
      codec: 'html',
      direction: 'encode',
      input: { kind: 'text', text: accented },
      options: { quotes: true, nonAscii: true },
      target: 'text',
    });
    expect(result.kind).toBe('text');
    expect(performance.now() - started).toBeLessThan(timeLimit(BUDGET));
  }, 60_000);
});
