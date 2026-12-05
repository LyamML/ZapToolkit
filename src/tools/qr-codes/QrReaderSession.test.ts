import { JPEG_SCAN_LIMIT } from '../../engines/image/ImageSignature';
import { jpegHeader } from '../../engines/image/testing';
import { QrError } from '../../engines/qr/QrError';
import type { ReadImage } from '../../workers/QrWorkerClient';
import { QrReaderSession, type ImageReader } from './QrReaderSession';

/** A PNG header announcing the given size, padded to `bytes`. */
function pngFile(name: string, width = 100, height = 100, bytes = 24): File {
  const header = new Uint8Array(Math.max(24, bytes));
  header.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
  new DataView(header.buffer).setUint32(16, width);
  new DataView(header.buffer).setUint32(20, height);
  return new File([header], name, { type: 'image/png' });
}

function readerOf(answer: () => Promise<ReadImage>): ImageReader & { calls: number } {
  const reader = {
    calls: 0,
    read: () => {
      reader.calls += 1;
      return answer();
    },
  };
  return reader;
}

const found = (...texts: string[]): ReadImage => ({
  width: 100,
  height: 100,
  codes: texts.map((text, index) => ({
    text,
    box: { x: index * 10, y: 0, width: 10, height: 10 },
  })),
});

describe('QrReaderSession', () => {
  it('starts empty', () => {
    expect(new QrReaderSession(readerOf(() => Promise.resolve(found()))).getState()).toEqual({
      status: 'idle',
    });
  });

  it('reads an image and recognises what the code holds, opening nothing (nominal)', async () => {
    const session = new QrReaderSession(
      readerOf(() => Promise.resolve(found('https://exemple.fr'))),
    );
    const file = pngFile('capture.png');

    await session.read(file);

    const state = session.getState();
    expect(state).toMatchObject({
      status: 'found',
      source: 'image',
      image: { file, width: 100, height: 100 },
      items: [{ scanned: { kind: 'url', raw: 'https://exemple.fr' }, box: { x: 0 } }],
    });
  });

  it('shows "reading" while the worker works', async () => {
    let finish: (image: ReadImage) => void = () => undefined;
    const reader = readerOf(() => new Promise((resolve) => (finish = resolve)));
    const session = new QrReaderSession(reader);
    const reading = session.read(pngFile('photo.png'));
    expect(session.getState()).toEqual({ status: 'reading', fileName: 'photo.png' });
    await vi.waitFor(() => {
      expect(reader.calls).toBe(1);
    });

    finish(found('x'));
    await reading;
    expect(session.getState().status).toBe('found');
  });

  it('lists every code of the image, in the order given (A14)', async () => {
    const session = new QrReaderSession(
      readerOf(() => Promise.resolve(found('WIFI:S:Bureau;T:nopass;;', 'tel:+33123', 'Salle B'))),
    );

    await session.read(pngFile('affiche.png'));

    const state = session.getState();
    expect(state.status === 'found' && state.items.map(({ scanned }) => scanned.kind)).toEqual([
      'wifi',
      'phone',
      'text',
    ]);
  });

  it('says when no code is found (E13)', async () => {
    const session = new QrReaderSession(readerOf(() => Promise.resolve(found())));

    await session.read(pngFile('chat.png'));

    expect(session.getState()).toEqual({ status: 'none', fileName: 'chat.png' });
  });

  it('shows malformed content as text, without error (E15)', async () => {
    const session = new QrReaderSession(readerOf(() => Promise.resolve(found('WIFI:T:WPA;;'))));

    await session.read(pngFile('a.png'));

    expect(session.getState()).toMatchObject({ items: [{ scanned: { kind: 'text' } }] });
  });

  it.each([
    ['a PDF', new File(['%PDF-1.7'], 'doc.pdf'), 'not-an-image'],
    ['an SVG', new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], 'x.svg'), 'not-an-image'],
    [
      'an AVIF (read by the image tool, not here)',
      new File(
        [new Uint8Array([0, 0, 0, 16, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66, 0, 0, 0, 0])],
        'photo.avif',
      ),
      'not-an-image',
    ],
    [
      'a PNG without its size',
      new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'cut.png'),
      'not-an-image',
    ],
    [
      'a JPEG whose size is not in its first megabyte',
      new File([jpegHeader(10, 10, JPEG_SCAN_LIMIT)], 'photo.jpg'),
      'image-unreadable',
    ],
    ['a file over 20 MB', pngFile('big.png', 100, 100, 20 * 1024 * 1024 + 1), 'image-too-large'],
    ['a decompression bomb', pngFile('bomb.png', 50_000, 50_000), 'image-too-many-pixels'],
  ])('refuses %s before any decoding (E9 to E11)', async (_, file, code) => {
    const reader = readerOf(() => Promise.resolve(found('x')));
    const session = new QrReaderSession(reader);

    await session.read(file);

    expect(session.getState()).toMatchObject({
      status: 'failed',
      error: { code, fileName: file.name },
    });
    expect(reader.calls).toBe(0);
  });

  it('reads a photo whose metadata fills more than 64 KB', async () => {
    const reader = readerOf(() => Promise.resolve(found('photo')));
    const session = new QrReaderSession(reader);

    await session.read(new File([jpegHeader(4000, 3000, 200_000)], 'photo.jpg'));

    expect(session.getState()).toMatchObject({ status: 'found' });
  });

  it('names the file in the errors of the worker (E12, E14)', async () => {
    const session = new QrReaderSession(
      readerOf(() => Promise.reject(new QrError('decode-timeout', 'too slow'))),
    );

    await session.read(pngFile('lent.png'));

    expect(session.getState()).toMatchObject({
      status: 'failed',
      error: { code: 'decode-timeout', fileName: 'lent.png' },
    });
  });

  it('turns an unknown failure into an unreadable image', async () => {
    const session = new QrReaderSession(readerOf(() => Promise.reject(new Error('boom'))));

    await session.read(pngFile('abime.png'));

    expect(session.getState()).toMatchObject({ error: { code: 'image-unreadable' } });
  });

  it('keeps only the last image when a new one comes during reading (A15)', async () => {
    const answers: ((image: ReadImage) => void)[] = [];
    const session = new QrReaderSession(
      readerOf(() => new Promise((resolve) => answers.push(resolve))),
    );
    const first = session.read(pngFile('one.png'));
    await vi.waitFor(() => {
      expect(answers).toHaveLength(1);
    });
    const second = session.read(pngFile('two.png'));
    await vi.waitFor(() => {
      expect(answers).toHaveLength(2);
    });

    answers[1]?.(found('two'));
    await second;
    answers[0]?.(found('one'));
    await first;

    expect(session.getState()).toMatchObject({ items: [{ scanned: { raw: 'two' } }] });
  });

  it('shows the codes of the camera, with no image', () => {
    const session = new QrReaderSession(readerOf(() => Promise.resolve(found())));
    const listener = vi.fn();
    session.subscribe(listener);

    session.showScanned(['mailto:a@b.fr']);

    expect(session.getState()).toMatchObject({
      status: 'found',
      source: 'camera',
      image: undefined,
      items: [{ scanned: { kind: 'email' }, box: undefined }],
    });
    expect(listener).toHaveBeenCalledOnce();
  });

  it('goes back to the drop zone', () => {
    const session = new QrReaderSession(readerOf(() => Promise.resolve(found())));
    session.showScanned(['x']);

    session.clear();

    expect(session.getState()).toEqual({ status: 'idle' });
  });
});
