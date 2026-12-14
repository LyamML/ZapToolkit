import { describe, expect, it, vi } from 'vitest';

import { EncodingEngine, loadHtmlDecoder } from './EncodingEngine';
import { EncodingExamples } from './EncodingExamples';
import {
  CODEC_IDS,
  DEFAULT_OPTIONS,
  ENCODING_LIMITS,
  isByteCodec,
  isCodecId,
  type CodecId,
  type CodecRequest,
} from './EncodingTypes';
import { timeLimit } from '../../test-timing';

function request<C extends CodecId>(
  codec: C,
  direction: 'encode' | 'decode',
  text: string,
): CodecRequest<C> {
  return {
    codec,
    direction,
    input: { kind: 'text', text },
    options: DEFAULT_OPTIONS[codec],
    target: 'text',
  };
}

describe('EncodingEngine', () => {
  it('has the eleven codings of the list', () => {
    expect(CODEC_IDS).toHaveLength(11);
    expect(isCodecId('base64')).toBe(true);
    expect(isCodecId('morse')).toBe(false);
    expect(isByteCodec('hex')).toBe(true);
    expect(isByteCodec('url')).toBe(false);
  });

  it('round-trips the example of each coding (spec 7, nominal)', async () => {
    const engine = new EncodingEngine();
    // ROT13 has no direction: its example is the text itself.
    for (const codec of CODEC_IDS.filter((id) => id !== 'rot13')) {
      const plain = EncodingExamples.plain(codec);
      const encoded = EncodingExamples.for(engine, codec, 'decode');
      const back = request(codec, 'decode', encoded);
      await engine.prepare(back);
      expect(engine.run(back)).toMatchObject({ kind: 'text', text: plain });
      expect(EncodingExamples.for(engine, codec, 'encode')).toBe(plain);
    }
  });

  it('gives the examples of the spec', () => {
    const engine = new EncodingEngine();
    expect(EncodingExamples.for(engine, 'base64', 'decode')).toBe(
      'Q2Fmw6kgY3LDqG1lIMOgIDIg4oKsIOKckw==',
    );
    expect(engine.run(request('base64', 'encode', 'Café crème à 2 € ✓'))).toMatchObject({
      stats: { inputBytes: 25, outputChars: 36 },
    });
    expect(EncodingExamples.for(engine, 'rot13', 'decode')).toBe('Café crème à 2 € ✓');
    expect(EncodingExamples.plain('url')).toContain('lyamml.fr');
    expect(EncodingExamples.plain('html')).toContain('<p');
  });

  it('loads the HTML entities only to decode them, and once', async () => {
    const load = vi.fn(loadHtmlDecoder);
    const engine = new EncodingEngine(ENCODING_LIMITS, load);
    const encode = request('html', 'encode', '<b>');
    expect(engine.needsPreparing(encode)).toBe(false);
    await engine.prepare(encode);
    expect(load).not.toHaveBeenCalled();
    const decode = request('html', 'decode', '&lt;b&gt;');
    expect(engine.needsPreparing(decode)).toBe(true);
    expect(() => engine.run(decode)).toThrow('not loaded');
    await engine.prepare(decode);
    await engine.prepare(decode);
    expect(load).toHaveBeenCalledTimes(1);
    expect(engine.run(decode)).toMatchObject({ text: '<b>' });
  });

  it('refuses a text past 10 MB before any work (E4)', () => {
    const engine = new EncodingEngine({ ...ENCODING_LIMITS, maxTextBytes: 4 });
    expect(engine.run(request('base64', 'encode', 'abcé'))).toEqual({
      kind: 'fault',
      fault: { code: 'input-too-large', bytes: 5, limit: 4 },
    });
    expect(engine.run(request('base64', 'encode', 'abé')).kind).toBe('text');
  });

  it('refuses a file past 20 MB before any work (E5)', () => {
    const engine = new EncodingEngine({ ...ENCODING_LIMITS, maxFileBytes: 2 });
    const file = (size: number): CodecRequest<'base64'> => ({
      codec: 'base64',
      direction: 'encode',
      input: { kind: 'bytes', bytes: new Uint8Array(size), type: '' },
      options: DEFAULT_OPTIONS.base64,
      target: 'file',
    });
    expect(engine.run(file(3))).toMatchObject({ fault: { code: 'input-too-large', bytes: 3 } });
    expect(engine.run(file(2))).toMatchObject({ kind: 'text', text: 'AAA=' });
  });

  it('refuses a binary of 6 MB of text, past 50 MB, without computing it (E6)', () => {
    const engine = new EncodingEngine();
    const text = 'a'.repeat(6 * 1024 * 1024);
    expect(engine.run(request('binary', 'encode', text))).toEqual({
      kind: 'fault',
      fault: { code: 'output-too-large', limit: ENCODING_LIMITS.maxOutput },
    });
  });

  it('types a data URI by the bytes first, then by the type given (A4)', () => {
    const engine = new EncodingEngine();
    const file = (bytes: Uint8Array, type: string): CodecRequest<'base64'> => ({
      codec: 'base64',
      direction: 'encode',
      input: { kind: 'bytes', bytes, type },
      options: { urlSafe: false, dataUri: true },
      target: 'file',
    });
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(engine.run(file(png, 'image/jpeg'))).toMatchObject({
      text: 'data:image/png;base64,iVBORw0KGgo=',
    });
    expect(engine.run(file(Uint8Array.from([104, 105]), 'text/plain'))).toMatchObject({
      text: 'data:text/plain;base64,aGk=',
    });
  });

  it('decodes to a file in the File tab (A5)', () => {
    const engine = new EncodingEngine();
    const result = engine.run({ ...request('base64', 'decode', 'iVBORw0KGgo='), target: 'file' });
    expect(result).toMatchObject({ kind: 'file', detected: { kind: 'png' } });
  });

  it('decodes ROT13 like it encodes', () => {
    const engine = new EncodingEngine();
    expect(engine.run(request('rot13', 'decode', 'Uryyb'))).toMatchObject({ text: 'Hello' });
  });

  it('reads the bytes given to a decoding as a text', () => {
    const engine = new EncodingEngine();
    const bytes = new TextEncoder().encode('Zg==');
    expect(
      engine.run({ ...request('base64', 'decode', ''), input: { kind: 'bytes', bytes, type: '' } }),
    ).toMatchObject({ text: 'f' });
  });

  it('encodes 1 MB of text in Base64 quickly (spec § 4)', () => {
    const engine = new EncodingEngine();
    const text = 'Café crème ✓ '.repeat(80_000);
    const start = performance.now();
    expect(engine.run(request('base64', 'encode', text)).kind).toBe('text');
    // Generous: the test machine may be slow; the spec asks for 100 ms on a laptop.
    expect(performance.now() - start).toBeLessThan(timeLimit(1_000));
  });

  it('keeps the bytes of every byte coding identical for every text', () => {
    const engine = new EncodingEngine();
    for (const codec of CODEC_IDS.filter(isByteCodec)) {
      const encoded = engine.run(request(codec, 'encode', '\0é😀'));
      if (encoded.kind !== 'text') throw new Error('Expected a text');
      expect(engine.run(request(codec, 'decode', encoded.text))).toMatchObject({
        text: '\0é😀',
        stats: { outputBytes: 7 },
      });
    }
  });
});
