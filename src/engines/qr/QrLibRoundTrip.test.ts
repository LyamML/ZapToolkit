import { _BYTES, _ECC_BLOCKS, _WORDS_PER_BLOCK } from 'qr';

import { ContentAnalyzer } from './ContentAnalyzer';
import { ErrorCorrection } from './ErrorCorrection';
import { QrCapacity } from './QrCapacity';
import type { QrError } from './QrError';
import { QrLibDecoder } from './QrLibDecoder';
import { QrLibEncoder } from './QrLibEncoder';
import { QrPayload } from './QrPayload';
import { composeImages, renderMatrix, SAMPLE_CONTENTS } from './testing';

const encoder = new QrLibEncoder();
const decoder = new QrLibDecoder();
const analyzer = new ContentAnalyzer();

async function roundTrip(text: string, level = ErrorCorrection.DEFAULT): Promise<string[]> {
  return decoder.decode(renderMatrix(encoder.encode(text, level), { scale: 3 }));
}

describe('qr library adapters: encode → render → decode', () => {
  it.each(SAMPLE_CONTENTS.map((content) => [content.kind, content] as const))(
    'gives back a %s content, fields included',
    async (_, content) => {
      const text = QrPayload.prepare(content, 'M');

      expect(await roundTrip(text)).toEqual([text]);
      expect(analyzer.analyze(text)).toHaveProperty('content', content);
    },
  );

  it.each([
    ['ASCII', 'https://exemple.fr/?a=1&b=2'],
    ['accents', 'Ça marche à l’école, déjà !'],
    ['emoji', 'QR ⚡ 😀'],
    ['digits only', '0123456789'],
    ['upper-case alphanumeric', 'HELLO WORLD'],
  ])('keeps %s byte for byte', async (_, text) => {
    expect(await roundTrip(text)).toEqual([text]);
  });

  it('holds the full capacity of version 40 at level H (1 273 bytes)', async () => {
    const text = 'é'.repeat(636) + 'a';
    const matrix = encoder.encode(text, 'H');

    expect(matrix.version).toBe(40);
    expect(await decoder.decode(renderMatrix(matrix, { scale: 2 }))).toEqual([text]);
  });

  it.each(ErrorCorrection.LEVELS)('uses the smallest version at level %s', (level) => {
    const text = 'a'.repeat(QrCapacity.maxBytes(level, 5));

    expect(encoder.encode(text, level).version).toBe(5);
    expect(encoder.encode(`${text}a`, level).version).toBe(6);
  });

  it('writes no ECI header: the bit stream fits the byte capacity exactly', () => {
    expect(encoder.encode('a'.repeat(17), 'L').version).toBe(1);
  });

  it('refuses empty content and content over the capacity, before calling the library', () => {
    expect(() => encoder.encode('', 'M')).toThrow(
      expect.objectContaining({ code: 'content-empty' }) as QrError,
    );
    expect(() => encoder.encode('a'.repeat(2332), 'M')).toThrow(
      expect.objectContaining({ code: 'content-too-long' }) as QrError,
    );
  });

  it('wraps an unexpected library failure in a QrError', () => {
    const failing = new QrLibEncoder(() => {
      throw new Error('boom');
    });

    expect(() => failing.encode('a', 'M')).toThrow(
      expect.objectContaining({ code: 'encode-failed' }) as QrError,
    );
  });

  it('agrees with the library on the capacity table', () => {
    const levels = { L: 'low', M: 'medium', Q: 'quartile', H: 'high' } as const;
    for (const level of ErrorCorrection.LEVELS) {
      for (let version = 1; version <= 40; version += 1) {
        const index = version - 1;
        const dataBytes =
          (_BYTES[index] ?? 0) -
          (_WORDS_PER_BLOCK[levels[level]][index] ?? 0) * (_ECC_BLOCKS[levels[level]][index] ?? 0);
        const lengthBits = version <= 9 ? 8 : 16;

        expect(QrCapacity.maxBytes(level, version)).toBe(
          Math.floor((dataBytes * 8 - 4 - lengthBits) / 8),
        );
      }
    }
  });
});

describe('QrLibDecoder: several codes in one image (D-043)', () => {
  const tile = (text: string) => renderMatrix(encoder.encode(text, 'M'), { scale: 3 });

  it('reads three codes side by side, from left to right', async () => {
    const [a, b, c] = [tile('premier'), tile('deuxième'), tile('troisième')];
    const image = composeImages(3 * a.width + 40, a.height + 20, [
      { image: b, x: a.width + 20, y: 10 },
      { image: c, x: 2 * a.width + 40, y: 0 },
      { image: a, x: 0, y: 20 },
    ]);

    expect(await decoder.decode(image)).toEqual(['premier', 'deuxième', 'troisième']);
  });

  it('reads a grid in reading order: top row first, then left to right', async () => {
    const [a, b, c, d] = ['un', 'deux', 'trois', 'quatre'].map(tile) as [
      ReturnType<typeof tile>,
      ReturnType<typeof tile>,
      ReturnType<typeof tile>,
      ReturnType<typeof tile>,
    ];
    const step = a.width + 10;
    const image = composeImages(2 * step, 2 * step, [
      { image: d, x: step, y: step },
      { image: c, x: 0, y: step },
      { image: b, x: step, y: 0 },
      { image: a, x: 0, y: 0 },
    ]);

    expect(await decoder.decode(image)).toEqual(['un', 'deux', 'trois', 'quatre']);
  });

  it('lists the same content only once', async () => {
    const a = tile('même');
    const image = composeImages(2 * a.width, a.height, [
      { image: a, x: 0, y: 0 },
      { image: a, x: a.width, y: 0 },
    ]);

    expect(await decoder.decode(image)).toEqual(['même']);
  });

  it('gives an empty list when there is no code', async () => {
    const blank = composeImages(200, 200, []);

    expect(await decoder.decode(blank)).toEqual([]);
  });
});
