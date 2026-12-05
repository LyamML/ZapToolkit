import type { OutputFormat } from './EncodeSettings';
import { EncoderRouter, type EncoderRouterOptions, type PixelEncoder } from './EncoderRouter';
import { ImageError } from './ImageError';

type Image = string;

function encoder(format: OutputFormat, origin: string): PixelEncoder<Image> {
  return {
    format,
    encode: (image) => Promise.resolve(new TextEncoder().encode(`${origin}:${format}:${image}`)),
  };
}

function router(overrides: Partial<EncoderRouterOptions<Image>> = {}) {
  const avif = vi.fn(() => Promise.resolve(encoder('avif', 'wasm')));
  const webp = vi.fn(() => Promise.resolve(encoder('webp', 'wasm')));
  const routing = new EncoderRouter<Image>({
    native: new Set<OutputFormat>(['jpeg', 'png', 'webp']),
    nativeEncoder: (format) => encoder(format, 'native'),
    wasm: { avif, webp },
    wasmAvailable: true,
    ...overrides,
  });
  return { routing, avif, webp };
}

async function origin(encoding: Promise<PixelEncoder<Image>>): Promise<string> {
  const bytes = await (await encoding).encode('x', 80);
  return new TextDecoder().decode(bytes);
}

describe('EncoderRouter', () => {
  it('uses the browser for what it writes, loading no WebAssembly (A4)', async () => {
    const { routing, avif, webp } = router();

    expect(await origin(routing.encoderFor('webp'))).toBe('native:webp:x');
    expect(await origin(routing.encoderFor('jpeg'))).toBe('native:jpeg:x');
    expect(avif).not.toHaveBeenCalled();
    expect(webp).not.toHaveBeenCalled();
  });

  it('loads the AVIF encoder on the first need only, then keeps it', async () => {
    const { routing, avif } = router();

    expect(routing.needsLoading('avif')).toBe(true);
    expect(await origin(routing.encoderFor('avif'))).toBe('wasm:avif:x');
    await routing.encoderFor('avif');
    expect(avif).toHaveBeenCalledTimes(1);
    expect(routing.needsLoading('avif')).toBe(false);
    expect(routing.needsLoading('jpeg')).toBe(false);
  });

  it('writes WebP with jSquash where the browser cannot (Safari)', async () => {
    const { routing, webp } = router({ native: new Set<OutputFormat>(['jpeg', 'png']) });

    expect(routing.writable()).toEqual(new Set(['jpeg', 'png', 'avif', 'webp']));
    expect(await origin(routing.encoderFor('webp'))).toBe('wasm:webp:x');
    expect(webp).toHaveBeenCalledTimes(1);
  });

  it('offers no AVIF without WebAssembly', async () => {
    const { routing, avif } = router({ wasmAvailable: false });

    expect(routing.writable()).toEqual(new Set(['jpeg', 'png', 'webp']));
    await expect(routing.encoderFor('avif')).rejects.toMatchObject({ code: 'encoder-unavailable' });
    expect(avif).not.toHaveBeenCalled();
    expect(routing.needsLoading('avif')).toBe(false);
  });

  it('remembers an encoder that failed to load, and does not try again (E14)', async () => {
    const avif = vi.fn(() => Promise.reject(new Error('404')));
    const { routing } = router({ wasm: { avif } });

    const first = await routing.encoderFor('avif').catch((error: unknown) => error);
    await routing.encoderFor('avif').catch(() => undefined);

    expect(first).toBeInstanceOf(ImageError);
    expect(first).toMatchObject({ code: 'encoder-unavailable', format: 'avif' });
    expect(avif).toHaveBeenCalledTimes(1);
    expect(routing.writable().has('avif')).toBe(false);
    expect(routing.needsLoading('avif')).toBe(false);
    expect(await origin(routing.encoderFor('png'))).toBe('native:png:x');
  });

  it('has no encoder for a format nobody writes', async () => {
    const { routing } = router({ native: new Set<OutputFormat>(['jpeg']), wasm: {} });

    await expect(routing.encoderFor('png')).rejects.toMatchObject({ code: 'encoder-unavailable' });
    expect(routing.needsLoading('png')).toBe(false);
  });
});
