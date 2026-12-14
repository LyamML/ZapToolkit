import { describe, expect, it } from 'vitest';

import { forgedGif, forgedPng, forgedWebp } from '../image/forgedFiles';
import { jpegHeader } from '../image/testing';
import { FileSignature } from './FileSignature';
import { timeLimit } from '../../test-timing';

const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);

function pngOf(width: number, height: number): Uint8Array {
  const png = forgedPng([]);
  new DataView(png.buffer).setUint32(16, width);
  new DataView(png.buffer).setUint32(20, height);
  return png;
}

describe('FileSignature', () => {
  it('recognises images by their bytes, with their size', () => {
    expect(FileSignature.detect(forgedPng([]))).toEqual({
      kind: 'png',
      mime: 'image/png',
      extension: 'png',
      image: true,
      size: { width: 2, height: 3 },
      previewable: true,
    });
    expect(FileSignature.detect(jpegHeader(640, 480))).toMatchObject({
      kind: 'jpeg',
      extension: 'jpg',
      size: { width: 640, height: 480 },
    });
    expect(FileSignature.detect(forgedGif(1))?.kind).toBe('gif');
    expect(FileSignature.detect(forgedWebp())?.kind).toBe('webp');
  });

  it('recognises an icon, 0 meaning 256 pixels', () => {
    const ico = new Uint8Array(22);
    ico.set([0, 0, 1, 0, 1, 0, 0, 32]);
    expect(FileSignature.detect(ico)).toMatchObject({
      kind: 'ico',
      mime: 'image/x-icon',
      size: { width: 256, height: 32 },
      previewable: true,
    });
    const empty = new Uint8Array(22);
    empty.set([0, 0, 1, 0, 0, 0]);
    expect(FileSignature.detect(empty)).toBeUndefined();
  });

  it('does not preview an image past 50 Mpx, or without a size (E7)', () => {
    expect(FileSignature.detect(pngOf(10_000, 6_000))).toMatchObject({
      kind: 'png',
      size: { width: 10_000, height: 6_000 },
      previewable: false,
    });
    expect(FileSignature.detect(pngOf(0, 0))).toMatchObject({
      size: undefined,
      previewable: false,
    });
  });

  it('recognises an SVG by the start of its text, scripts or not (spec § 5)', () => {
    const trapped = bytesOf(
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)" width="64" height="32"><script>alert(2)</script></svg>',
    );
    expect(FileSignature.detect(trapped)).toMatchObject({
      kind: 'svg',
      mime: 'image/svg+xml',
      size: { width: 64, height: 32 },
      previewable: true,
    });
    expect(FileSignature.detect(bytesOf('<svg viewBox="0 0 20 10"/>'))?.size).toEqual({
      width: 20,
      height: 10,
    });
    expect(FileSignature.detect(bytesOf('<?xml version="1.0"?><svg></svg>'))).toMatchObject({
      size: undefined,
      previewable: true,
    });
    expect(
      FileSignature.detect(
        bytesOf('<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN"><svg width="1" height="1"/>'),
      ),
    ).toMatchObject({ kind: 'svg', previewable: false });
  });

  it('recognises a few common files that are not shown', () => {
    const kinds = [
      ['%PDF-1.7', 'pdf'],
      ['PK\u0003\u0004', 'zip'],
      ['\u001f\u008b', 'gzip'],
      ['RIFF\0\0\0\0WAVE', 'wav'],
      ['ID3', 'mp3'],
      ['OggS', 'ogg'],
    ] as const;
    for (const [start, kind] of kinds) {
      const bytes = Uint8Array.from(start, (char) => char.charCodeAt(0));
      expect(FileSignature.detect(bytes)).toMatchObject({ kind, image: false, previewable: false });
    }
  });

  it('does not recognise HTML, scripts or random bytes', () => {
    expect(FileSignature.detect(bytesOf('<html><body>hi</body></html>'))).toBeUndefined();
    expect(FileSignature.detect(bytesOf('alert(1)'))).toBeUndefined();
    expect(FileSignature.detect(new Uint8Array([0xff, 0xfe, 0xfd]))).toBeUndefined();
    expect(FileSignature.detect(new Uint8Array())).toBeUndefined();
  });
});

describe('FileSignature on a large file', () => {
  it('reads only the head of the file, so a 20 MB file is told apart at once', () => {
    const big = new Uint8Array(20 * 1024 * 1024);
    big.set(new TextEncoder().encode(`<svg width="1${' '.repeat(60_000)}x" height="2">`));
    const started = performance.now();
    expect(FileSignature.detect(big)?.kind).toBe('svg');
    expect(performance.now() - started).toBeLessThan(timeLimit(500));
  });
});
