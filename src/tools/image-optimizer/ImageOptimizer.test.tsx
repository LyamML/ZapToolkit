import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { FavoritesContext } from '../../app/favorites/favoritesContext';
import { FavoritesStore } from '../../app/favorites/FavoritesStore';
import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import type { OutputFormat } from '../../engines/image/EncodeSettings';
import { ImageError } from '../../engines/image/ImageError';
import type { PipelineResult } from '../../engines/image/ImagePipeline';
import type { ImageProcessor, ProcessRequest } from '../../engines/image/ImageProcessor';
import { jpegHeader } from '../../engines/image/testing';
import { saveFile } from '../../ui/saveFile';
import { imageOptimizer } from './definition';
import { ImageOptimizer } from './ImageOptimizer';
import { ImageOptimizerSession } from './ImageOptimizerSession';
import { presetFor } from './presets';

vi.mock('../../ui/saveFile', () => ({ saveFile: vi.fn() }));

function photo(name: string, width = 4032, height = 3024): File {
  const bytes = new Uint8Array(3000);
  bytes.set(jpegHeader(width, height));
  return new File([bytes], name, { type: 'image/jpeg' });
}

const heic = (): File =>
  new File(
    [Uint8Array.from([0, 0, 0, 16, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63, 0, 0, 0, 0])],
    'IMG_2041.heic',
  );

/** Answers at once, with a result 10 times lighter at the size asked. */
class QuickProcessor implements ImageProcessor {
  readonly requests: ProcessRequest[] = [];
  formats = new Set<OutputFormat>(['jpeg', 'png', 'webp', 'avif']);
  failWith: ImageError | undefined;

  writable(): Promise<Set<OutputFormat>> {
    return Promise.resolve(this.formats);
  }

  process(request: ProcessRequest): Promise<PipelineResult> {
    this.requests.push(request);
    if (this.failWith !== undefined) {
      return Promise.reject(this.failWith);
    }
    const side = request.size.kind === 'longest' ? request.size.side : 4032;
    return Promise.resolve({
      bytes: new Uint8Array(300),
      format: request.output,
      width: side,
      height: Math.round((side * 3) / 4),
      sourceWidth: 4032,
      sourceHeight: 3024,
      kept: false,
      heavier: false,
      animated: false,
    });
  }

  cancelAll(): void {
    // Nothing waits: every answer is immediate.
  }
}

function aliasFor(preset: string) {
  const alias = imageOptimizer.aliases.find((candidate) => candidate.preset === preset);
  if (alias === undefined) {
    throw new Error(`No alias for ${preset}`);
  }
  return alias;
}

interface SetUpOptions {
  readonly preset?: string;
  readonly locale?: Locale;
  readonly supported?: boolean;
  readonly example?: () => Promise<File>;
}

function setUp({
  preset = 'optimize',
  locale = 'en',
  supported = true,
  example = () => Promise.resolve(photo('photo.jpg')),
}: SetUpOptions = {}) {
  const processor = new QuickProcessor();
  const session = new ImageOptimizerSession({
    processor,
    svg: { draw: () => Promise.reject(new Error('unused')) },
    schedule: (work) => {
      queueMicrotask(work);
      return () => undefined;
    },
  });
  const alias = aliasFor(preset);
  session.start(presetFor(preset).settings);
  const view = render(
    <LocaleContext.Provider value={locale}>
      <FavoritesContext value={new FavoritesStore(window.localStorage)}>
        <ImageOptimizer
          alias={alias}
          session={session}
          loadExample={example}
          supported={supported}
        />
      </FavoritesContext>
    </LocaleContext.Provider>,
  );
  return { processor, session, view };
}

/** The example button of the drop zone (the guide under the tool has another one). */
function exampleButton(): HTMLElement {
  return within(screen.getByRole('region', { name: 'Drop images' })).getByRole('button', {
    name: 'Try with an example',
  });
}

async function drop(files: File[]): Promise<void> {
  const user = userEvent.setup({ applyAccept: false });
  await user.upload(screen.getByTestId('image-file-input'), files);
}

beforeEach(() => {
  let next = 0;
  URL.createObjectURL = vi.fn(() => `blob:zap/${String((next += 1))}`);
  URL.revokeObjectURL = vi.fn();
  vi.mocked(saveFile).mockClear();
});

describe('ImageOptimizer, empty screen', () => {
  it('shows the drop zone in the middle, and nothing else (mockup, Empty)', () => {
    setUp({ locale: 'fr' });

    expect(screen.getByRole('heading', { level: 1, name: 'Optimiser et convertir' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Dépose des images' })).toBeVisible();
    expect(
      screen.getByText('Une ou plusieurs, en JPEG, PNG, WebP, AVIF, GIF, BMP ou SVG.'),
    ).toBeVisible();
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
  });

  it('names the expected format on an "x to y" address (spec § 1)', () => {
    setUp({ preset: 'svg-to-png' });

    expect(screen.getByText('One or more, in SVG.')).toBeVisible();
  });

  it('loads the example photo (A10), and says when it cannot', async () => {
    const { processor } = setUp();
    await userEvent.click(exampleButton());
    await waitFor(() => {
      expect(processor.requests).toHaveLength(1);
    });

    cleanupAndFailExample();
    await userEvent.click(exampleButton());
    expect(await screen.findByText('The example could not be loaded.')).toBeVisible();
  });

  it('says why a file alone is refused, and stays empty (E1)', async () => {
    setUp();

    await drop([new File(['%PDF-1.7'], 'devis.pdf')]);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '"devis.pdf" is not a JPEG, PNG, WebP, AVIF, GIF, BMP or SVG image.',
    );
  });

  it('says so when the browser cannot work on images (E10)', () => {
    setUp({ supported: false });

    expect(screen.getByText('Your browser cannot process images here.')).toBeVisible();
    expect(screen.queryByTestId('image-file-input')).not.toBeInTheDocument();
  });
});

/** Re-renders the tool with an example that fails to load. */
function cleanupAndFailExample(): void {
  document.body.innerHTML = '';
  setUp({ example: () => Promise.reject(new Error('offline')) });
}

describe('ImageOptimizer, one image', () => {
  it('compares before and after, and gives the result (nominal)', async () => {
    setUp({ locale: 'fr' });

    await drop([photo('plage-ete.jpg')]);

    expect(await screen.findByRole('group', { name: 'Comparaison avant et après' })).toBeVisible();
    const side = screen.getByRole('complementary', { name: 'Résultat et réglages' });
    await waitFor(() => {
      expect(within(side).getByText(/^−90\s%$/)).toBeVisible();
    });
    expect(screen.getByText('plage-ete.jpg')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Télécharger l’image' })).toBeEnabled();
  });

  it('moves the divider with the keyboard (A1)', async () => {
    setUp();
    await drop([photo('a.jpg')]);
    const slider = await screen.findByRole('slider', { name: 'Position of the divider' });

    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(slider).toHaveAttribute('aria-valuenow', '55');
    fireEvent.keyDown(slider, { key: 'ArrowLeft', shiftKey: true });
    expect(slider).toHaveAttribute('aria-valuenow', '30');
    fireEvent.keyDown(slider, { key: 'End' });
    expect(slider).toHaveAttribute('aria-valuenow', '100');
    fireEvent.keyDown(slider, { key: 'Home' });
    expect(slider).toHaveAttribute('aria-valuenow', '0');
  });

  it('encodes again when a setting changes, with the new value (point 6)', async () => {
    const { processor } = setUp();
    await drop([photo('a.jpg')]);
    await screen.findByRole('slider', { name: 'Position of the divider' });

    await userEvent.click(screen.getByRole('radio', { name: 'WebP' }));
    await userEvent.click(screen.getByRole('radio', { name: '1,920' }));

    await waitFor(() => {
      expect(processor.requests.at(-1)).toMatchObject({
        output: 'webp',
        size: { kind: 'longest', side: 1920 },
      });
    });
    expect(await screen.findByText('WebP 80%')).toBeVisible();
  });

  it('saves the result under the name of the original, new extension (point 7)', async () => {
    setUp({ preset: 'web' });
    await drop([photo('plage-ete.jpg')]);
    const button = await screen.findByRole('button', { name: 'Download the image' });
    await waitFor(() => {
      expect(button).toBeEnabled();
    });

    await userEvent.click(button);

    expect(saveFile).toHaveBeenCalledWith(expect.any(Uint8Array), 'plage-ete.webp', 'image/webp');
  });

  it('opens "Other size…" on the resize address, with the lock closed (A5)', async () => {
    setUp({ preset: 'resize' });
    await drop([photo('a.jpg')]);

    const width = await screen.findByLabelText('Width');
    expect(width).toHaveValue('1920');
    expect(screen.getByRole('button', { name: 'Keep proportions' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('shows the background only for a transparent image written as JPEG (A2)', async () => {
    setUp({ preset: 'png-to-jpg' });
    const png = new Uint8Array(33);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
    new DataView(png.buffer).setUint32(16, 800);
    new DataView(png.buffer).setUint32(20, 800);

    await drop([new File([png], 'logo.png')]);

    expect(
      await screen.findByText('JPEG has no transparency: logo.png will get this background.'),
    ).toBeVisible();
  });

  it('turns AVIF off with the reason when its encoder cannot load (E14)', async () => {
    const { processor } = setUp({ locale: 'fr', preset: 'optimize' });
    processor.failWith = new ImageError('encoder-unavailable', 'x', { format: 'avif' });
    await drop([photo('a.jpg')]);

    await userEvent.click(await screen.findByRole('radio', { name: 'AVIF' }));

    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'AVIF' })).toBeDisabled();
    });
    expect(screen.getByText('Ce navigateur ne sait pas créer d’AVIF.')).toBeVisible();
    expect(screen.getByText('Impossible de préparer l’encodeur AVIF.')).toBeVisible();
  });

  it('goes back to the empty screen when the file is removed (A9)', async () => {
    setUp();
    await drop([photo('a.jpg')]);

    await userEvent.click(await screen.findByRole('button', { name: 'Remove a.jpg' }));

    expect(screen.getByRole('heading', { name: 'Drop images' })).toBeVisible();
  });

  it('takes images pasted with Ctrl V', async () => {
    setUp();
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: { files: [photo('capture.jpg')] } });

    act(() => {
      document.body.dispatchEvent(event);
    });

    expect(await screen.findByText('capture.jpg')).toBeVisible();
  });
});

describe('ImageOptimizer, a batch', () => {
  it('lists the images, runs them on a click, then offers the ZIP (nominal)', async () => {
    setUp({ locale: 'fr' });
    await drop([photo('plage-ete.jpg'), photo('vue-du-port.jpg')]);

    await userEvent.click(await screen.findByRole('button', { name: 'Optimiser 2 images' }));

    expect(await screen.findByText('2 images optimisées')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Télécharger le ZIP' }));
    expect(saveFile).toHaveBeenCalledWith(expect.any(Uint8Array), 'images.zip', 'application/zip');
    expect(screen.getAllByText('Fait')).toHaveLength(2);
  });

  it('keeps a refused file in the list with its reason (E11)', async () => {
    setUp({ locale: 'fr' });

    await drop([photo('plage-ete.jpg'), heic()]);

    expect(await screen.findByText('Format non pris en charge (HEIC)')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Optimiser 1 image' })).toBeEnabled();
  });

  it('saves the one valid image alone, not in a ZIP (A16)', async () => {
    setUp();
    await drop([photo('plage-ete.jpg'), heic()]);
    await userEvent.click(await screen.findByRole('button', { name: 'Optimize 1 image' }));

    await userEvent.click(await screen.findByRole('button', { name: 'Download the image' }));

    expect(saveFile).toHaveBeenCalledWith(expect.any(Uint8Array), 'plage-ete.jpg', 'image/jpeg');
  });

  it('opens one image of the list, then goes back (A12)', async () => {
    setUp();
    await drop([photo('a.jpg'), photo('b.jpg')]);

    await userEvent.click(await screen.findByRole('button', { name: 'Compare b.jpg' }));
    expect(await screen.findByRole('slider', { name: 'Position of the divider' })).toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: 'Back to the list' }));
    // The image compared already has its result: one is left.
    expect(screen.getByRole('button', { name: 'Optimize 1 image' })).toBeVisible();
  });

  it('names the files with the suffix chosen (spec § 2.4)', async () => {
    setUp({ preset: 'web' });
    await drop([photo('plage-ete.jpg'), photo('b.jpg')]);

    await userEvent.type(await screen.findByLabelText('Add to the end of the name'), '-web');

    expect(screen.getByText('Example: plage-ete-web.webp')).toBeVisible();
  });

  it('removes a line (A15)', async () => {
    setUp();
    await drop([photo('a.jpg'), photo('b.jpg')]);

    await userEvent.click(await screen.findByRole('button', { name: 'Remove a.jpg' }));

    expect(await screen.findByRole('slider', { name: 'Position of the divider' })).toBeVisible();
  });
});
