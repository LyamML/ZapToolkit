import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LocaleContext } from '../../app/i18n/LocaleContext';
import type { Locale } from '../../app/i18n/Locale';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { catalog } from '../../app/catalog/catalogData';
import { ToolSearch } from '../../app/catalog/ToolSearch';
import type { QrDecoder } from '../../engines/qr/QrDecoder';
import { QrLibDecoder } from '../../engines/qr/QrLibDecoder';
import { QrLibEncoder } from '../../engines/qr/QrLibEncoder';
import { QrLimits } from '../../engines/qr/QrLimits';
import { ReadabilityCheck } from '../../engines/qr/ReadabilityCheck';
import type { ReadImage } from '../../workers/QrWorkerClient';
import { CameraSession, type CameraDevices } from './CameraSession';
import { qrCodes } from './definition';
import { QrCodes } from './QrCodes';
import { QrCreatorSession, type LogoDrawer, type QrPainter } from './QrCreatorSession';
import { QrReaderSession, type ImageReader } from './QrReaderSession';

vi.mock('../../ui/saveFile', () => ({ saveFile: vi.fn() }));

const painter: QrPainter = {
  paint: (raster) =>
    Promise.resolve({
      pixels: raster.image,
      png: () => Promise.resolve(new Blob(['png'], { type: 'image/png' })),
    }),
};
const logoDrawer: LogoDrawer = { draw: () => Promise.reject(new Error('unused')) };

/** Codes "held" by each test image: the fake reader hands them back, as the worker would. */
const heldCodes = new WeakMap<Blob, readonly string[]>();

const imageReader: ImageReader = {
  read: (file: Blob): Promise<ReadImage> => {
    const texts = heldCodes.get(file) ?? [];
    return Promise.resolve({
      width: 400,
      height: 200,
      codes: texts.map((text, index) => ({
        text,
        box: { x: 10 + index * 120, y: 20, width: 100, height: 100 },
      })),
    });
  },
};

/** A PNG header announcing 400 × 200 pixels, holding the given codes. */
function image(codes: readonly string[]): File {
  const header = new Uint8Array(24);
  header.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
  new DataView(header.buffer).setUint32(16, 400);
  new DataView(header.buffer).setUint32(20, 200);
  const file = new File([header], 'photo.png', { type: 'image/png' });
  heldCodes.set(file, codes);
  return file;
}

/** A paste of one file, as the browser sends it. */
function paste(target: EventTarget, file: File): void {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { files: [file] } });
  target.dispatchEvent(event);
}

function aliasFor(preset: string): ToolAlias {
  const alias = qrCodes.aliases.find((candidate) => candidate.preset === preset);
  if (alias === undefined) {
    throw new Error(`No alias for ${preset}`);
  }
  return alias;
}

class FakeTrack extends EventTarget {
  readyState: 'live' | 'ended' = 'live';

  constructor(readonly deviceId: string) {
    super();
  }

  stop(): void {
    this.readyState = 'ended';
  }

  getSettings(): MediaTrackSettings {
    return { deviceId: this.deviceId };
  }
}

const TWO_CAMERAS = [
  { kind: 'videoinput', deviceId: 'back', label: 'Back camera' },
  { kind: 'videoinput', deviceId: 'front', label: 'Front camera' },
] as MediaDeviceInfo[];

function setUp(
  preset = 'create-text',
  locale: Locale = 'en',
  getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStream>,
  cameras: MediaDeviceInfo[] = [],
) {
  const creator = new QrCreatorSession({
    encoder: new QrLibEncoder(),
    checker: new ReadabilityCheck(new QrLibDecoder()),
    painter,
    logoDrawer,
  });
  const tracks: FakeTrack[] = [];
  const asked = vi.fn(
    getUserMedia ??
      ((constraints: MediaStreamConstraints) => {
        const wanted = constraints.video;
        const exact =
          typeof wanted === 'object' && typeof wanted.deviceId === 'object'
            ? (wanted.deviceId as { exact: string }).exact
            : 'back';
        const track = new FakeTrack(exact);
        tracks.push(track);
        return Promise.resolve({
          getTracks: () => [track],
          getVideoTracks: () => [track],
        } as unknown as MediaStream);
      }),
  );
  const devices: CameraDevices = {
    getUserMedia: asked,
    enumerateDevices: () => Promise.resolve(cameras),
  };
  const camera = new CameraSession(devices, { document, window });
  const reader = new QrReaderSession(imageReader);
  const frameDecoder: QrDecoder = { decode: () => Promise.resolve([]) };
  const loadExample = vi.fn(() => Promise.resolve(image(['https://lyamml.fr'])));
  const user = userEvent.setup();
  render(
    <LocaleContext.Provider value={locale}>
      <QrCodes
        alias={aliasFor(preset)}
        creator={creator}
        reader={reader}
        camera={camera}
        decoder={frameDecoder}
        limits={QrLimits.standard()}
        loadExample={loadExample}
      />
    </LocaleContext.Provider>,
  );
  return { user, creator, reader, camera, asked, tracks, loadExample };
}

describe('QrCodes, Create', () => {
  it('opens the Wi-Fi template on its address, and describes the code without its password', async () => {
    const { user } = setUp('create-wifi');

    expect(screen.getByRole('combobox', { name: 'Content type' })).toHaveValue('wifi');
    await user.type(screen.getByLabelText('Network name'), 'Maison');
    await user.type(screen.getByLabelText('Password'), 'motdepasse');

    const code = await screen.findByRole('img', { name: 'QR code of the Wi-Fi network Maison' });
    expect(code.getAttribute('alt')).not.toContain('motdepasse');
    // The read-back decodes a 1 024 px image: slow under coverage.
    expect(
      await screen.findByText('Read successfully', undefined, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('A phone will join “Maison”.')).toBeInTheDocument();
  });

  it('opens with a link already there, and its code (D-047)', async () => {
    setUp();

    expect(screen.getByRole('textbox', { name: 'Link or text' })).toHaveValue('https://lyamml.fr');
    expect(await screen.findByRole('img', { name: 'QR code: https://lyamml.fr' })).toBeVisible();
  });

  it('keeps the downloads off until there is a code (E1)', async () => {
    const { user } = setUp();
    const png = screen.getByRole('button', { name: 'Download as PNG' });
    const field = screen.getByRole('textbox', { name: 'Link or text' });

    await user.clear(field);
    expect(png).toBeDisabled();
    expect(screen.getByRole('button', { name: 'As SVG' })).toBeDisabled();
    await user.type(field, 'https://exemple.fr');
    expect(png).toBeEnabled();
  });

  it('chooses the type of content in a list', async () => {
    const { user } = setUp();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Content type' }), 'Wi-Fi');

    expect(screen.getByLabelText('Network name')).toBeInTheDocument();
  });

  it('marks a wrong field once left, with its reason linked (E3)', async () => {
    const { user } = setUp('create-wifi');
    const password = screen.getByLabelText('Password');

    await user.type(screen.getByLabelText('Network name'), 'Bureau');
    await user.type(password, 'court');
    expect(password).not.toHaveAttribute('aria-invalid', 'true');
    await user.tab();

    expect(password).toHaveAttribute('aria-invalid', 'true');
    expect(password).toHaveAccessibleDescription(/8 to 63 characters, or 64 hexadecimal digits\./);
  });

  it('hides "Copy" where images cannot be copied (A8)', () => {
    setUp();

    expect(screen.queryByRole('button', { name: 'Copy image' })).not.toBeInTheDocument();
  });

  it('says the code is too long, with the numbers (E2)', async () => {
    const { user } = setUp();
    const field = screen.getByRole('textbox', { name: 'Link or text' });

    await user.click(field);
    await user.paste('a'.repeat(2332));

    expect(screen.getByText(/Too long for a QR code/)).toBeInTheDocument();
  });

  it('speaks French on a French page', () => {
    setUp('create-text', 'fr');

    expect(screen.getByRole('radio', { name: 'Créer' })).toBeChecked();
    expect(screen.getByRole('option', { name: 'Téléphone' })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Taille du PNG' })).toHaveAccessibleName(
      'Taille du PNG',
    );
  });
  it('sets the margin, with a remark below 4 modules (A5)', () => {
    setUp();
    const margin = screen.getByRole('slider', { name: 'Margin' });
    expect(margin).toHaveAttribute('aria-valuetext', '4 modules');
    expect(margin).not.toHaveAccessibleDescription();

    fireEvent.change(margin, { target: { value: '2' } });

    expect(margin).toHaveValue('2');
    expect(margin).toHaveAttribute('aria-valuetext', '2 modules');
    expect(margin).toHaveAccessibleDescription('Some readers need a margin of 4.');
  });

  it('keeps the PNG size within its limits, and says when a code does not fit (A5)', async () => {
    const { user } = setUp();
    await user.click(screen.getByRole('textbox', { name: 'Link or text' }));
    await user.paste('x'.repeat(1200));
    const side = screen.getByRole('slider', { name: 'PNG size' });
    expect(side).toHaveAttribute('min', '128');
    expect(side).toHaveAttribute('max', '4096');
    expect(side).toHaveAttribute('aria-valuetext', '1,024 px');

    fireEvent.change(side, { target: { value: '128' } });

    expect(side).toHaveValue('128');
    expect(screen.getByText(/Too small for this code: \d+ px at least\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download as PNG' })).toBeDisabled();
  });
});

describe('QrCodes, Read', () => {
  beforeEach(() => {
    // jsdom has no media playback.
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  });

  it('asks for nothing on arrival, and for the camera only on the click (A16)', async () => {
    const { user, asked } = setUp('scan');

    expect(screen.getByRole('radio', { name: 'Read' })).toBeChecked();
    expect(asked).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Use the camera' }));

    expect(asked).toHaveBeenCalledOnce();
    expect(await screen.findByRole('button', { name: 'Stop the camera' })).toHaveFocus();
  });

  it('stops the camera when going to Create', async () => {
    const { user, tracks } = setUp('scan');
    await user.click(screen.getByRole('button', { name: 'Use the camera' }));
    await screen.findByRole('button', { name: 'Stop the camera' });

    await user.click(screen.getByRole('radio', { name: 'Create' }));

    expect(tracks.map(({ readyState }) => readyState)).toEqual(['ended']);
  });

  it('says when the camera is refused, and keeps the image import (E16)', async () => {
    const { user } = setUp('scan', 'en', () =>
      Promise.reject(new DOMException('no', 'NotAllowedError')),
    );

    await user.click(screen.getByRole('button', { name: 'Use the camera' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The camera is blocked');
    expect(screen.getByRole('button', { name: 'Choose an image' })).toBeInTheDocument();
  });

  it('shows a link read in full, opened only by a real link to its normalised address', async () => {
    const { reader } = setUp('scan');

    await act(() => reader.read(image(['https://Exemple.fr/a b'])));

    const open = screen.getByRole('link', { name: 'Open the link' });
    expect(open).toHaveAttribute('href', 'https://exemple.fr/a%20b');
    expect(open).toHaveAttribute('rel', 'noopener noreferrer');
    expect(open).toHaveAttribute('target', '_blank');
    expect(screen.getByText('exemple.fr', { selector: 'dd' })).toBeInTheDocument();
  });

  it('never makes a link of a javascript: address (A10)', async () => {
    const { reader } = setUp('scan');

    await act(() => reader.read(image(['javascript:alert(1)'])));

    expect(screen.queryByRole('link', { name: 'Open the link' })).not.toBeInTheDocument();
    expect(screen.getByText('Zap does not open this kind of link.')).toBeInTheDocument();
    expect(screen.getByText('javascript:alert(1)')).toBeInTheDocument();
  });

  it('shows the HTML of a code as text', async () => {
    const { reader } = setUp('scan');

    await act(() => reader.read(image(['MECARD:N:<b>Bold</b>;;'])));

    expect(screen.getByText('<b>Bold</b>')).toBeInTheDocument();
    expect(document.querySelector('b')).toBeNull();
  });

  it('lists every code of the image, numbered (A14)', async () => {
    const { reader } = setUp('scan');

    await act(() =>
      reader.read(image(['https://a.fr', 'WIFI:S:Salle;T:WPA;P:12345678;;', 'Salle B'])),
    );

    expect(screen.getByRole('heading', { name: '3 codes found' })).toBeInTheDocument();
    const list = document.querySelector('.qr-code-list');
    expect(list).toBeInstanceOf(HTMLOListElement);
    expect(within(list as HTMLElement).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('Network Salle, WPA')).toBeInTheDocument();
  });

  it('offers to save a contact as a .vcf file, and an event as an .ics file (A12)', async () => {
    const { reader } = setUp('scan');

    await act(() => reader.read(image(['BEGIN:VCARD\nVERSION:3.0\nN:Martin;Camille\nEND:VCARD'])));
    expect(screen.getByRole('button', { name: 'Save contact (.vcf)' })).toBeInTheDocument();

    await act(() =>
      reader.read(image(['BEGIN:VEVENT\nSUMMARY:Pot\nDTSTART:20261205T170000Z\nEND:VEVENT'])),
    );
    expect(screen.getByRole('button', { name: 'Save event (.ics)' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /vcf/ })).not.toBeInTheDocument();
  });

  it('hides a Wi-Fi password until asked, and recreates the code (A11, A13)', async () => {
    const { user, reader } = setUp('scan');
    await act(() => reader.read(image(['WIFI:S:Maison;T:WPA;P:motdepasse;;'])));

    expect(screen.queryByText('motdepasse')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show the password' }));
    expect(screen.getByText('motdepasse')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit and recreate' }));
    expect(screen.getByRole('radio', { name: 'Create' })).toBeChecked();
    expect(screen.getByLabelText('Network name')).toHaveValue('Maison');
  });

  it('shows no result card before a reading (D-047)', () => {
    setUp('scan');

    expect(screen.getByRole('heading', { name: 'Drop an image' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Result' })).not.toBeInTheDocument();
    expect(document.querySelector('.qr-results, .qr-results-empty')).toBeNull();
  });

  it('reads the example image from the drop zone', async () => {
    const { user, loadExample } = setUp('scan');
    const zone = document.querySelector<HTMLElement>('.qr-drop');

    await user.click(
      within(zone as HTMLElement).getByRole('button', { name: 'Try with an example' }),
    );

    expect(loadExample).toHaveBeenCalledOnce();
    expect(await screen.findByRole('link', { name: 'Open the link' })).toBeInTheDocument();
  });

  it('says when no code is found (E13)', async () => {
    const { reader } = setUp('scan');

    await act(() => reader.read(image([])));

    expect(screen.getByRole('heading', { name: 'No code found' })).toBeInTheDocument();
  });
  it('shows "Camera active" while it films, then gives the focus back and says it stopped', async () => {
    const { user } = setUp('scan');
    await user.click(screen.getByRole('button', { name: 'Use the camera' }));
    expect(
      await screen.findByText('Camera active', { selector: ':not(.visually-hidden)' }),
    ).toBeVisible();
    // The camera's place of the result: an empty card, with no text.
    expect(document.querySelector('.qr-results-empty')).toBeEmptyDOMElement();

    await user.click(screen.getByRole('button', { name: 'Stop the camera' }));

    expect(screen.getByRole('button', { name: 'Use the camera' })).toHaveFocus();
    expect(screen.getByText('Camera stopped.')).toBeInTheDocument();
  });

  it('switches between the cameras of the device', async () => {
    const { user, asked, tracks } = setUp('scan', 'en', undefined, TWO_CAMERAS);
    await user.click(screen.getByRole('button', { name: 'Use the camera' }));
    const picker = await screen.findByRole('combobox', { name: 'Camera' });

    await user.selectOptions(picker, 'Front camera');

    expect(asked).toHaveBeenLastCalledWith({
      video: { deviceId: { exact: 'front' } },
      audio: false,
    });
    expect(tracks.map(({ readyState }) => readyState)).toEqual(['ended', 'live']);
    expect(await screen.findByRole('combobox', { name: 'Camera' })).toHaveValue('front');
  });

  it('says only that there is no camera when the device has none (E16)', async () => {
    const { user } = setUp('scan', 'en', () =>
      Promise.reject(new DOMException('no', 'NotFoundError')),
    );

    await user.click(screen.getByRole('button', { name: 'Use the camera' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /^No camera available on this device\.$/,
    );
    expect(screen.getByRole('button', { name: 'Use the camera' })).toBeDisabled();
  });

  it('still takes a dropped image when the camera is refused (E16)', async () => {
    const { user } = setUp('scan', 'en', () =>
      Promise.reject(new DOMException('no', 'NotAllowedError')),
    );
    await user.click(screen.getByRole('button', { name: 'Use the camera' }));
    const card = await screen.findByRole('alert');

    fireEvent.drop(card, { dataTransfer: { files: [image(['Salle B'])], types: ['Files'] } });

    expect(await screen.findByText('Salle B')).toBeInTheDocument();
  });

  it('moves the focus to the result once read', async () => {
    const { reader } = setUp('scan');

    await act(() => reader.read(image(['Salle B'])));

    expect(screen.getByRole('heading', { name: 'Result' })).toHaveFocus();
  });

  it('reads an image pasted on the page, but leaves a paste in a field alone', async () => {
    setUp('scan');
    const field = document.createElement('input');
    document.body.append(field);

    act(() => {
      paste(field, image(['in a field']));
    });
    expect(screen.queryByText('in a field')).not.toBeInTheDocument();

    act(() => {
      paste(document.body, image(['on the page']));
    });
    expect(await screen.findByText('on the page')).toBeInTheDocument();
    field.remove();
  });

  it('says when the example cannot be loaded', async () => {
    const { user, loadExample } = setUp('scan');
    loadExample.mockRejectedValueOnce(new Error('offline'));

    await user.click(screen.getByText('How it works'));
    const help = document.querySelector<HTMLElement>('.qr-help');
    await user.click(
      within(help as HTMLElement).getByRole('button', { name: 'Try with an example' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('The example could not be loaded.');
  });
});

describe('QrCodes, on a phone', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the code first, the settings in a drawer, and the exports in a bar below', async () => {
    const { user } = setUp();
    const drawer = screen.getByRole('region', { name: 'Content and appearance' });
    expect(within(drawer).getByRole('combobox', { name: 'Content type' })).toBeVisible();
    // Only the headline of the read-back, in a pill.
    expect(
      await screen.findByText('Read successfully', undefined, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.queryByText('A phone will offer to open this link.')).not.toBeInTheDocument();

    await user.click(within(drawer).getByRole('button', { name: 'Close' }));
    const edit = screen.getByRole('button', { name: 'Edit' });
    expect(drawer).not.toBeVisible();
    expect(edit).toHaveFocus();
    expect(edit).toHaveAttribute('aria-expanded', 'false');

    await user.click(edit);
    expect(drawer).toBeVisible();
  });

  it('keeps PNG in the bar, and SVG behind "More options"', async () => {
    const { user } = setUp();
    expect(screen.getByRole('button', { name: 'Download as PNG' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'As SVG' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'More options' }));
    expect(screen.getByRole('button', { name: 'As SVG' })).toBeVisible();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'As SVG' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More options' })).toHaveFocus();
  });

  it('shrinks the drop zone to one line once an image is read', async () => {
    const { reader } = setUp('scan');
    expect(screen.getByRole('button', { name: 'Use the camera' })).toHaveTextContent(/^$/);
    expect(screen.queryByText('or paste it with')).not.toBeInTheDocument();

    await act(() => reader.read(image(['Salle B'])));

    expect(screen.getByLabelText('Choose another image')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Drop an image' })).not.toBeInTheDocument();
    expect(screen.getByText('Salle B')).toBeInTheDocument();
  });
});

describe('QR codes in the catalogue', () => {
  it('is built, at its address', () => {
    const entry = catalog.findTool('qr-codes');

    expect(entry?.tool.path).toBe('/everyday/qr-code');
  });

  it.each(['wifi', 'vcard', 'scanner', 'lire un qr', 'read a qr code', 'créer un qr code'])(
    'is found when searching "%s"',
    (query) => {
      const found = new ToolSearch(catalog).find(query).map(({ tool }) => tool.id);

      expect(found).toContain('qr-codes');
    },
  );
});
