import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { DropZone } from './DropZone';

function renderZone(onFiles = vi.fn(), disabled = false): ReturnType<typeof vi.fn> {
  render(
    <DropZone
      accept=".pdf"
      multiple
      buttonLabel="Choisir des fichiers"
      onFiles={onFiles}
      disabled={disabled}
    >
      Dépose tes PDF ici
    </DropZone>,
  );
  return onFiles;
}

const pdf = new File(['%PDF-'], 'a.pdf', { type: 'application/pdf' });

describe('DropZone', () => {
  it('passes the files chosen with the file picker', async () => {
    const onFiles = renderZone();

    await userEvent.upload(screen.getByLabelText('Choisir des fichiers'), [pdf]);

    expect(onFiles).toHaveBeenCalledWith([pdf]);
  });

  it('passes dropped files', () => {
    const onFiles = renderZone();
    const zone = screen.getByText('Dépose tes PDF ici').parentElement as HTMLElement;

    fireEvent.dragOver(zone, { dataTransfer: { types: ['Files'], files: [pdf] } });
    expect(zone).toHaveClass('is-dragging');
    fireEvent.drop(zone, { dataTransfer: { types: ['Files'], files: [pdf] } });

    expect(onFiles).toHaveBeenCalledWith([pdf]);
    expect(zone).not.toHaveClass('is-dragging');
  });

  it('ignores a drag that holds no file', () => {
    renderZone();
    const zone = screen.getByText('Dépose tes PDF ici').parentElement as HTMLElement;

    fireEvent.dragOver(zone, { dataTransfer: { types: ['text/plain'], files: [] } });

    expect(zone).not.toHaveClass('is-dragging');
  });

  it('passes pasted files', () => {
    const onFiles = renderZone();

    fireEvent.paste(document, { clipboardData: { files: [pdf] } });

    expect(onFiles).toHaveBeenCalledWith([pdf]);
  });

  it('accepts nothing while disabled', () => {
    const onFiles = renderZone(vi.fn(), true);

    fireEvent.paste(document, { clipboardData: { files: [pdf] } });

    expect(onFiles).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Choisir des fichiers')).toBeDisabled();
  });
});
