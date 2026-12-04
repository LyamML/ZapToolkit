import { saveFile } from './saveFile';

describe('saveFile', () => {
  it('downloads the bytes under the given name through a temporary link', () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn(() => 'blob:zap/1');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    saveFile(new Uint8Array([1, 2]), 'devis.pdf', 'application/pdf');

    const link = click.mock.contexts[0] as HTMLAnchorElement;
    expect(link.download).toBe('devis.pdf');
    expect(document.querySelector('a[download]')).toBeNull();
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:zap/1');

    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
});
