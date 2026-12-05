import type { OutputFormat } from './EncodeSettings';
import { OutputFormats } from './OutputFormats';

const everything = new Set<OutputFormat>(['jpeg', 'png', 'webp', 'avif']);
const noWasm = new Set<OutputFormat>(['jpeg', 'png', 'webp']);

describe('OutputFormats.resolve', () => {
  it.each([
    ['jpeg', 'jpeg'],
    ['png', 'png'],
    ['webp', 'webp'],
    ['avif', 'avif'],
    ['gif', 'png'],
    ['bmp', 'png'],
    ['svg', 'png'],
  ] as const)('keeps a %s as %s', (source, expected) => {
    expect(OutputFormats.resolve(source, 'keep', everything)).toEqual({
      format: expected,
      replaced: false,
    });
  });

  it('writes the format chosen', () => {
    expect(OutputFormats.resolve('png', 'webp', everything).format).toBe('webp');
  });

  it('falls back on JPEG when the format cannot be written here (A4, E14)', () => {
    expect(OutputFormats.resolve('png', 'avif', noWasm)).toEqual({
      format: 'jpeg',
      replaced: true,
    });
    expect(OutputFormats.resolve('avif', 'keep', noWasm)).toEqual({
      format: 'jpeg',
      replaced: true,
    });
  });
});

describe('OutputFormats details', () => {
  it('asks for a background only for a JPEG of a format with transparency (A2)', () => {
    expect(OutputFormats.needsBackground('png', 'jpeg')).toBe(true);
    expect(OutputFormats.needsBackground('svg', 'jpeg')).toBe(true);
    expect(OutputFormats.needsBackground('jpeg', 'jpeg')).toBe(false);
    expect(OutputFormats.needsBackground('png', 'webp')).toBe(false);
  });

  it('names extensions and types', () => {
    expect(OUTPUT.map((format) => OutputFormats.extension(format))).toEqual([
      'jpg',
      'png',
      'webp',
      'avif',
    ]);
    expect(OutputFormats.mimeType('avif')).toBe('image/avif');
  });
});

const OUTPUT: OutputFormat[] = ['jpeg', 'png', 'webp', 'avif'];
