import { HexColor } from './HexColor';
import type { QrDecoder } from './QrDecoder';
import { QrLibDecoder } from './QrLibDecoder';
import { QrLibEncoder } from './QrLibEncoder';
import { QrStyle } from './QrStyle';
import { ReadabilityCheck, type ReadabilityContext } from './ReadabilityCheck';
import type { RgbaImage } from './RgbaImage';
import { renderMatrix } from './testing';

const IMAGE: RgbaImage = { width: 1, height: 1, data: new Uint8ClampedArray(4) };

function decoderAnswering(answer: string[] | Error): QrDecoder {
  return {
    decode: () => (answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer)),
  };
}

function context(changes: Partial<ReadabilityContext> = {}): ReadabilityContext {
  return { text: 'https://exemple.fr', style: QrStyle.standard(), correction: 'M', ...changes };
}

describe('ReadabilityCheck', () => {
  it('is verified when the decoder reads the exact text back', async () => {
    const check = new ReadabilityCheck(decoderAnswering(['other', 'https://exemple.fr']));

    expect(await check.verify(IMAGE, context())).toEqual({ status: 'verified' });
  });

  it('is not verified when the decoder reads another text', async () => {
    const check = new ReadabilityCheck(decoderAnswering(['https://exemple.fr/']));

    expect(await check.verify(IMAGE, context())).toMatchObject({ status: 'unverified' });
  });

  it('is not verified when the decoder reads nothing', async () => {
    const check = new ReadabilityCheck(decoderAnswering([]));

    expect(await check.verify(IMAGE, context())).toMatchObject({ status: 'unverified' });
  });

  it('is unchecked, not failed, when the decoder cannot run (E7)', async () => {
    const check = new ReadabilityCheck(decoderAnswering(new Error('worker down')));

    expect(await check.verify(IMAGE, context())).toEqual({ status: 'unchecked' });
  });

  it('reads a real code back, end to end', async () => {
    const text = 'WIFI:T:WPA;S:Bureau;P:motdepasse;;';
    const image = renderMatrix(new QrLibEncoder().encode(text, 'M'), { scale: 4 });

    expect(await new ReadabilityCheck(new QrLibDecoder()).verify(image, context({ text }))).toEqual(
      {
        status: 'verified',
      },
    );
  });
});

describe('ReadabilityCheck.diagnose', () => {
  const grey = HexColor.parse('#AAAAAA');
  const white = HexColor.parse('#FFFFFF');
  const black = HexColor.parse('#000000');

  it('blames the logo first, and offers to shrink it', () => {
    const style = QrStyle.standard().with({ logoSize: 'large', foreground: grey });

    expect(ReadabilityCheck.diagnose(context({ style }))).toEqual({
      cause: 'logo-too-large',
      fix: 'shrink-logo',
    });
  });

  it('offers to remove the logo once it is the smallest', () => {
    const style = QrStyle.standard().with({ logoSize: 'small' });

    expect(ReadabilityCheck.diagnose(context({ style })).fix).toBe('remove-logo');
  });

  it('then blames a weak contrast, with the default colours as the fix', () => {
    const style = QrStyle.standard().with({ foreground: grey, marginModules: 1 });

    expect(ReadabilityCheck.diagnose(context({ style }))).toEqual({
      cause: 'low-contrast',
      fix: 'default-colors',
    });
  });

  it('then inverted colours', () => {
    const style = QrStyle.standard().with({ foreground: white, background: black });

    expect(ReadabilityCheck.diagnose(context({ style }))).toEqual({
      cause: 'inverted',
      fix: 'default-colors',
    });
  });

  it('then a small margin', () => {
    const style = QrStyle.standard().with({ marginModules: 2 });

    expect(ReadabilityCheck.diagnose(context({ style }))).toEqual({
      cause: 'small-margin',
      fix: 'default-margin',
    });
  });

  it('then content too dense, with a higher correction as the fix', () => {
    expect(ReadabilityCheck.diagnose(context({ text: 'a'.repeat(300) }))).toEqual({
      cause: 'too-dense',
      fix: 'raise-correction',
    });
  });

  it('has no named cause otherwise, but still offers level H', () => {
    expect(ReadabilityCheck.diagnose(context())).toEqual({
      cause: undefined,
      fix: 'raise-correction',
    });
  });

  it('offers nothing more when the level is already H', () => {
    expect(ReadabilityCheck.diagnose(context({ correction: 'H' }))).toEqual({
      cause: undefined,
      fix: undefined,
    });
  });
});
