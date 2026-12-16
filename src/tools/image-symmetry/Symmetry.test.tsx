import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { FavoritesContext } from '../../app/favorites/favoritesContext';
import { FavoritesStore } from '../../app/favorites/FavoritesStore';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { ImageError } from '../../engines/image/ImageError';
import type { SymmetrySettings } from '../../engines/image/Symmetry';
import { saveFile } from '../../ui/saveFile';
import type { OpenedImage, SymmetryImaging, WrittenImage } from './imaging';
import { Symmetry } from './Symmetry';

vi.mock('../../ui/saveFile', () => ({ saveFile: vi.fn() }));

const file = (name: string): File => new File(['x'], name, { type: 'image/jpeg' });

/** Opens every file as a 1 000 × 500 image, and notes what it is asked to draw. */
class FakeImaging implements SymmetryImaging {
  readonly painted: SymmetrySettings[] = [];
  readonly written: SymmetrySettings[] = [];
  readonly closed: string[] = [];
  openError: ImageError | undefined;
  writeError: ImageError | undefined;

  open(source: File): Promise<OpenedImage> {
    if (this.openError !== undefined) {
      return Promise.reject(this.openError);
    }
    const bitmap = { width: 1000, height: 500, close: () => undefined } as ImageBitmap;
    return Promise.resolve({
      name: source.name,
      size: { width: 1000, height: 500 },
      format: 'jpeg',
      full: bitmap,
      preview: bitmap,
    });
  }

  paint(_canvas: HTMLCanvasElement, _image: OpenedImage, settings: SymmetrySettings): void {
    this.painted.push(settings);
  }

  write(_image: OpenedImage, settings: SymmetrySettings): Promise<WrittenImage> {
    this.written.push(settings);
    return this.writeError === undefined
      ? Promise.resolve({ bytes: new Uint8Array([1]), format: 'jpeg' })
      : Promise.reject(this.writeError);
  }

  close(image: OpenedImage): void {
    this.closed.push(image.name);
  }
}

function show(imaging = new FakeImaging()) {
  const view = render(
    <LocaleContext value="en">
      <FavoritesContext value={new FavoritesStore(localStorage)}>
        <Symmetry imaging={imaging} loadExample={() => Promise.resolve(file('photo.jpg'))} />
      </FavoritesContext>
    </LocaleContext>,
  );
  return { imaging, user: userEvent.setup(), unmount: view.unmount };
}

async function showOpened() {
  const shown = show();
  await shown.user.click(screen.getByRole('button', { name: 'Try with an example' }));
  const frame = await screen.findByRole('group', { name: 'Preview of the symmetry' });
  frame.setPointerCapture = () => undefined;
  frame.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 500 }) as DOMRect;
  return { ...shown, frame };
}

const column = () => screen.getByRole('slider', { name: 'Position of the vertical line' });
const row = () => screen.getByRole('slider', { name: 'Position of the horizontal line' });

beforeEach(() => {
  vi.mocked(saveFile).mockClear();
});

describe('Symmetry', () => {
  it('mirrors the left half on the right as soon as an image is open', async () => {
    const { imaging } = await showOpened();

    expect(column()).toHaveAttribute('aria-valuenow', '50');
    expect(screen.queryByRole('slider', { name: /horizontal/ })).not.toBeInTheDocument();
    expect(imaging.painted.at(-1)).toMatchObject({
      axis: 'vertical',
      column: { position: 0.5, keep: 'start' },
    });
  });

  it('slides the line with the pointer, until it is released', async () => {
    const { imaging, frame } = await showOpened();

    fireEvent.pointerDown(frame, { clientX: 300, clientY: 100, button: 0 });
    expect(column()).toHaveAttribute('aria-valuenow', '30');
    fireEvent.pointerMove(frame, { clientX: 620, clientY: 100 });
    expect(imaging.painted.at(-1)?.column.position).toBeCloseTo(0.62);
    fireEvent.pointerMove(frame, { clientX: 5000, clientY: 100 });
    expect(column()).toHaveAttribute('aria-valuenow', '95');
    fireEvent.pointerUp(frame);
    fireEvent.pointerMove(frame, { clientX: 100, clientY: 100 });
    expect(column()).toHaveAttribute('aria-valuenow', '95');
  });

  it('moves both lines from the image, or one from its handle', async () => {
    const { user, frame } = await showOpened();
    await user.click(screen.getByRole('radio', { name: 'Both' }));

    fireEvent.pointerDown(frame, { clientX: 400, clientY: 100, button: 0 });
    fireEvent.pointerUp(frame);
    expect(column()).toHaveAttribute('aria-valuenow', '40');
    expect(row()).toHaveAttribute('aria-valuenow', '20');

    fireEvent.pointerDown(row(), { clientX: 900, clientY: 350, button: 0 });
    fireEvent.pointerUp(frame);
    expect(column()).toHaveAttribute('aria-valuenow', '40');
    expect(row()).toHaveAttribute('aria-valuenow', '70');
  });

  it('moves the line with the keyboard', async () => {
    const { user } = await showOpened();
    column().focus();

    await user.keyboard('{ArrowRight}');
    expect(column()).toHaveAttribute('aria-valuenow', '51');
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    expect(column()).toHaveAttribute('aria-valuenow', '41');
    await user.keyboard('{Home}');
    expect(column()).toHaveAttribute('aria-valuenow', '5');
    await user.click(screen.getByRole('button', { name: 'Centre the line' }));
    expect(column()).toHaveAttribute('aria-valuenow', '50');
  });

  it('downloads what is shown, with the side kept and the crop', async () => {
    const { imaging, user, frame } = await showOpened();
    await user.click(screen.getByRole('radio', { name: 'Right' }));
    fireEvent.pointerDown(frame, { clientX: 300, clientY: 100, button: 0 });
    fireEvent.pointerUp(frame);
    expect(screen.getByText('1,000 × 500 px')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Crop to a perfect symmetry' }));
    expect(screen.getByText('600 × 500 px')).toBeInTheDocument();
    expect(screen.getByTestId('symmetry-crop')).toHaveStyle({ left: '0%', width: '60%' });

    await user.click(screen.getByRole('button', { name: 'Download' }));
    expect(imaging.written).toEqual([
      {
        axis: 'vertical',
        column: { position: 0.3, keep: 'end' },
        row: { position: 0.5, keep: 'start' },
        even: true,
      },
    ]);
    expect(saveFile).toHaveBeenCalledWith(new Uint8Array([1]), 'photo-mirror.jpg', 'image/jpeg');
  });

  it('says why a file is refused, and why an image could not be written', async () => {
    const imaging = new FakeImaging();
    imaging.openError = new ImageError('not-an-image', 'no', { fileName: 'notes.jpg' });
    const { user } = show(imaging);
    await user.upload(screen.getByTestId('symmetry-file-input'), file('notes.jpg'));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('"notes.jpg" is not a JPEG');
    });

    imaging.openError = undefined;
    imaging.writeError = new ImageError('encode-failed', 'no');
    await user.upload(screen.getByTestId('symmetry-file-input'), file('a.jpg'));
    await user.click(await screen.findByRole('button', { name: 'Download' }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('The image could not be created');
    });
    expect(saveFile).not.toHaveBeenCalled();
  });

  it('opens a pasted image in place of the other, and frees what it leaves', async () => {
    const { imaging, user, unmount } = await showOpened();
    fireEvent.paste(document.body, { clipboardData: { files: [file('b.jpg'), file('c.jpg')] } });
    expect(await screen.findByText('b.jpg')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('One image at a time');
    expect(imaging.closed).toEqual(['photo.jpg']);

    await user.click(screen.getByRole('button', { name: 'Remove b.jpg' }));
    expect(screen.getByRole('heading', { name: 'Drop an image' })).toBeInTheDocument();
    unmount();
    expect(imaging.closed).toEqual(['photo.jpg', 'b.jpg']);
  });
});
