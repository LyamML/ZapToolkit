import { JPEG_SCAN_LIMIT } from '../../engines/image/ImageSignature';
import { jpegHeader } from '../../engines/image/testing';
import { HexColor } from '../../engines/qr/HexColor';
import type { QrDecoder } from '../../engines/qr/QrDecoder';
import { QrError } from '../../engines/qr/QrError';
import { QrLibDecoder } from '../../engines/qr/QrLibDecoder';
import { QrLibEncoder } from '../../engines/qr/QrLibEncoder';
import { ReadabilityCheck } from '../../engines/qr/ReadabilityCheck';
import type { RgbaImage } from '../../engines/qr/RgbaImage';
import {
  CHECK_DELAY_MS,
  PNG_SIDE,
  QrCreatorSession,
  type LogoDrawer,
  type PaintedQr,
  type QrPainter,
} from './QrCreatorSession';

/** Hands the engine's pixels back as they are, like a canvas with no logo picture. */
class FakePainter implements QrPainter {
  painted = 0;
  /** Side of each image drawn. */
  sides: number[] = [];
  png: () => Promise<Blob> = () => Promise.resolve(new Blob(['png'], { type: 'image/png' }));

  paint(raster: { image: RgbaImage }): Promise<PaintedQr> {
    this.painted += 1;
    this.sides.push(raster.image.width);
    return Promise.resolve({ pixels: raster.image, png: () => this.png() });
  }
}

const drawer: LogoDrawer = {
  draw: (file) =>
    Promise.resolve({
      name: file.name,
      pngBase64: 'iVBORw0KGgo=',
      picture: {} as CanvasImageSource,
    }),
};

/** A PNG header announcing the given size. */
function pngFile(name: string, width = 64, height = 64, extra = 0): File {
  const header = new Uint8Array(24 + extra);
  header.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
  new DataView(header.buffer).setUint32(16, width);
  new DataView(header.buffer).setUint32(20, height);
  return new File([header], name, { type: 'image/png' });
}

function setUp(decoder: QrDecoder = new QrLibDecoder()) {
  const painter = new FakePainter();
  const session = new QrCreatorSession({
    encoder: new QrLibEncoder(),
    checker: new ReadabilityCheck(decoder),
    painter,
    logoDrawer: drawer,
  });
  return { session, painter };
}

async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(CHECK_DELAY_MS);
}

describe('QrCreatorSession', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts on an empty link or text, with no preview (E1)', () => {
    const { session } = setUp();

    expect(session.getState()).toMatchObject({
      kind: 'text',
      correction: 'M',
      outcome: { status: 'empty' },
      check: undefined,
    });
  });

  it('encodes a link, then checks it reads back once typing pauses', async () => {
    const { session, painter } = setUp();
    session.setForm('text', { text: 'https://exemple.fr' });

    expect(session.getState().outcome).toMatchObject({
      status: 'ready',
      text: 'https://exemple.fr',
    });
    expect(session.getState().check).toEqual({ status: 'pending' });
    expect(painter.painted).toBe(0);

    await settle();

    expect(session.getState().check).toEqual({ status: 'verified' });
  });

  it('only keeps the last check when typing goes on', async () => {
    const { session, painter } = setUp();
    session.setForm('text', { text: 'a' });
    await vi.advanceTimersByTimeAsync(CHECK_DELAY_MS - 1);
    session.setForm('text', { text: 'ab' });
    await settle();

    expect(painter.painted).toBe(1);
    expect(session.getState().check).toEqual({ status: 'verified' });
  });

  it('reports a code that does not read back, with its likely cause (A6)', async () => {
    const { session } = setUp({ decode: () => Promise.resolve(['something else']) });
    session.setForm('text', { text: 'hello' });
    await settle();

    expect(session.getState().check).toMatchObject({
      status: 'unverified',
      fix: 'raise-correction',
    });
  });

  it('says the check could not run when the decoder fails, without blocking (E7)', async () => {
    const { session } = setUp({ decode: () => Promise.reject(new Error('no worker')) });
    session.setForm('text', { text: 'hello' });
    await settle();

    expect(session.getState().check).toEqual({ status: 'unchecked' });
    await expect(session.exportPng()).resolves.toBeInstanceOf(Blob);
  });

  it('lists the invalid fields and shows no code (E3)', () => {
    const { session } = setUp();
    session.setKind('wifi');
    session.setForm('wifi', { ssid: 'Bureau', password: 'court' });

    expect(session.getState().outcome).toEqual({
      status: 'invalid',
      issues: [{ field: 'password', code: 'wpa-password' }],
    });
  });

  it('refuses content over the capacity, with the numbers (E2)', () => {
    const { session } = setUp();
    session.setForm('text', { text: 'a'.repeat(2332) });

    expect(session.getState().outcome).toEqual({ status: 'too-long', bytes: 2332, maxBytes: 2331 });
    session.setCorrection('L');
    expect(session.getState().outcome.status).toBe('ready');
  });

  it('flags a code above version 10 as dense', () => {
    const { session } = setUp();
    session.setForm('text', { text: 'a'.repeat(214) });

    expect(session.getState().outcome).toMatchObject({ dense: true });
  });

  it('keeps the fields of each template when switching (A3)', () => {
    const { session } = setUp();
    session.setForm('text', { text: 'lien' });
    session.setKind('wifi');
    session.setForm('wifi', { ssid: 'Maison' });
    session.setKind('text');

    expect(session.getState().forms.text.text).toBe('lien');
    expect(session.getState().forms.wifi.ssid).toBe('Maison');
  });

  it('builds a Wi-Fi code', () => {
    const { session } = setUp();
    session.setKind('wifi');
    session.setForm('wifi', { ssid: 'Maison', password: 'motdepasse' });

    expect(session.getState().outcome).toMatchObject({
      text: 'WIFI:T:WPA;S:Maison;P:motdepasse;;',
    });
  });

  it('uses the colours chosen, in the SVG too (A5)', () => {
    const { session } = setUp();
    session.setForm('text', { text: 'x' });
    session.setColors({ foreground: HexColor.parse('#123456') });

    expect(session.getState().style.foreground.toString()).toBe('#123456');
    expect(session.exportSvg()).toContain('#123456');
  });

  it('opens a template with the fields of a code that was read (A13)', () => {
    const { session } = setUp();
    session.load('phone', { phone: { number: '+33 1 23' } });

    expect(session.getState()).toMatchObject({ kind: 'phone', outcome: { text: 'tel:+33123' } });
  });

  describe('logo (A7)', () => {
    it('forces level H, keeps the chosen level, and restores it when removed', async () => {
      const { session } = setUp();
      session.setCorrection('Q');
      await session.addLogo(pngFile('logo.png'));

      expect(session.getState()).toMatchObject({
        correction: 'H',
        chosenCorrection: 'Q',
        logoName: 'logo.png',
      });
      expect(session.getState().style.logoSize).toBe('medium');

      session.removeLogo();
      expect(session.getState()).toMatchObject({ correction: 'Q', logoName: undefined });
      expect(session.getState().style.logoSize).toBe('none');
    });

    it('puts the redrawn logo in the SVG', async () => {
      const { session } = setUp();
      session.setForm('text', { text: 'x' });
      await session.addLogo(pngFile('logo.png'));

      expect(session.exportSvg()).toContain('data:image/png;base64,iVBORw0KGgo=');
    });

    it('takes a JPEG logo whose metadata fills more than 64 KB', async () => {
      const { session } = setUp();

      await session.addLogo(new File([jpegHeader(400, 400, 100_000)], 'logo.jpg'));

      expect(session.getState().logoName).toBe('logo.jpg');
    });

    it('changes size and checks again', async () => {
      const { session, painter } = setUp();
      session.setForm('text', { text: 'https://exemple.fr' });
      await session.addLogo(pngFile('logo.png'));
      await settle();
      session.setLogoSize('large');
      await settle();

      expect(session.getState().style.logoSize).toBe('large');
      expect(painter.painted).toBe(2);
    });

    it('offers to shrink a logo that hides too much, then to remove it (A6)', async () => {
      const { session } = setUp({ decode: () => Promise.resolve([]) });
      session.setForm('text', { text: 'x' });
      await session.addLogo(pngFile('logo.png'));
      session.setLogoSize('large');
      await settle();
      expect(session.getState().check).toMatchObject({
        cause: 'logo-too-large',
        fix: 'shrink-logo',
      });

      session.applyFix('shrink-logo');
      expect(session.getState().style.logoSize).toBe('medium');
      session.applyFix('shrink-logo');
      await settle();
      expect(session.getState().style.logoSize).toBe('small');
      expect(session.getState().check).toMatchObject({ fix: 'remove-logo' });

      session.applyFix('remove-logo');
      expect(session.getState().logoName).toBeUndefined();
    });

    it.each([
      [
        'an SVG',
        new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], 'logo.svg'),
        'logo-not-an-image',
      ],
      ['a GIF', new File(['GIF89a\u0001\u0000\u0001\u0000'], 'logo.gif'), 'logo-not-an-image'],
      ['a fake PNG', new File(['not really'], 'logo.png'), 'logo-not-an-image'],
      [
        'a JPEG whose size is not in its first megabyte',
        new File([jpegHeader(64, 64, JPEG_SCAN_LIMIT)], 'logo.jpg'),
        'image-unreadable',
      ],
      ['a logo over 2 MB', pngFile('big.png', 64, 64, 2 * 1024 * 1024), 'logo-too-large'],
      ['a logo over 4 096 px', pngFile('wide.png', 4097, 10), 'logo-too-many-pixels'],
    ])('refuses %s, and adds no logo (E5)', async (_, file, code) => {
      const { session } = setUp();

      await expect(session.addLogo(file)).rejects.toMatchObject({ code, fileName: file.name });
      expect(session.getState().logoName).toBeUndefined();
    });
  });

  describe('fixes (A6)', () => {
    it('restores the default colours, margin, or raises the level', () => {
      const { session } = setUp();
      session.setColors({ foreground: HexColor.parse('#EEEEEE') });
      session.applyFix('default-colors');
      expect(session.getState().style.foreground.toString()).toBe('#1C1A14');

      session.applyFix('default-margin');
      expect(session.getState().style.marginModules).toBe(4);

      session.applyFix('raise-correction');
      expect(session.getState().correction).toBe('H');
    });
  });

  describe('margin and PNG size (A5)', () => {
    it('starts with a margin of 4 modules and a PNG of 1 024 px', () => {
      const { session } = setUp();

      expect(session.getState()).toMatchObject({ pngSide: 1024, style: { marginModules: 4 } });
    });

    it('changes the margin, and says when it is below 4 modules', () => {
      const { session } = setUp();
      session.setForm('text', { text: 'x' });

      session.setMargin(2);

      expect(session.getState().style.marginModules).toBe(2);
      expect(session.getState().style.warnings()).toContain('small-margin');
    });

    it('keeps the margin between 0 and 10 modules', () => {
      const { session } = setUp();

      session.setMargin(14);
      expect(session.getState().style.marginModules).toBe(10);
      session.setMargin(-3);
      expect(session.getState().style.marginModules).toBe(0);
      session.setMargin(Number.NaN);
      expect(session.getState().style.marginModules).toBe(0);
    });

    it('saves the PNG at the size chosen, kept between 128 and 4 096 px', async () => {
      const { session, painter } = setUp();
      session.setForm('text', { text: 'https://exemple.fr' });

      session.setPngSide(300.4);
      await session.exportPng();

      expect(painter.sides).toEqual([300]);
      session.setPngSide(9000);
      expect(session.getState().pngSide).toBe(4096);
      session.setPngSide(12);
      expect(session.getState().pngSide).toBe(128);
    });

    it('reads back a large PNG at 1 024 px, and a small one at its own size', async () => {
      const { session, painter } = setUp();
      session.setForm('text', { text: 'https://exemple.fr' });
      session.setPngSide(2048);
      await settle();
      session.setPngSide(300);
      await settle();

      expect(painter.sides).toEqual([1024, 300]);
      expect(session.getState().check).toEqual({ status: 'verified' });
    });

    it('says how many pixels a code needs when the PNG is too small for it', async () => {
      const { session } = setUp();
      session.setForm('text', { text: 'x'.repeat(1500) });

      session.setPngSide(128);

      const { minPngSide } = session.getState();
      expect(minPngSide).toBeGreaterThan(128);
      await expect(session.exportPng()).rejects.toMatchObject({ code: 'export-failed' });
    });
  });

  describe('export', () => {
    it('saves the PNG of the code as checked, painted once', async () => {
      const { session, painter } = setUp();
      session.setForm('text', { text: 'x' });
      await settle();

      const png = await session.exportPng();

      expect(png.type).toBe('image/png');
      expect(painter.painted).toBe(1);
    });

    it('draws the PNG at the default size of D-043', () => {
      expect(PNG_SIDE).toBe(1024);
    });

    it('fails cleanly when the canvas gives no image (E6)', async () => {
      const { session, painter } = setUp();
      painter.png = () => Promise.reject(new Error('toBlob gave null'));
      session.setForm('text', { text: 'x' });

      await expect(session.exportPng()).rejects.toMatchObject({ code: 'export-failed' });
    });

    it('has nothing to save without content', async () => {
      const { session } = setUp();

      expect(() => session.exportSvg()).toThrow(QrError);
      await expect(session.exportPng()).rejects.toBeInstanceOf(QrError);
    });

    it('stops a pending check when disposed', async () => {
      const { session, painter } = setUp();
      session.setForm('text', { text: 'x' });
      session.dispose();
      await settle();

      expect(painter.painted).toBe(0);
    });
  });
});
