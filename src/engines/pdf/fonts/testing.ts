import liberationBold from '../../../../public/fonts/liberation/LiberationSans-Bold.ttf?inline';
import liberationRegular from '../../../../public/fonts/liberation/LiberationSans-Regular.ttf?inline';

/** The bytes of a `data:` URL, as Vite gives `?inline` assets. */
function bytesOfDataUrl(url: string): Uint8Array {
  const binary = atob(url.slice(url.indexOf(',') + 1));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/** Test helper: Liberation Sans, the free font Zap serves, as raw bytes. */
export function liberationSans(bold = false): Uint8Array {
  return bytesOfDataUrl(bold ? liberationBold : liberationRegular);
}

/** A copy of a TrueType font whose `OS/2.fsType` licence bits are replaced. */
export function withFsType(font: Uint8Array, fsType: number): Uint8Array {
  const copy = font.slice();
  const view = new DataView(copy.buffer);
  const count = view.getUint16(4);
  for (let index = 0; index < count; index += 1) {
    const record = 12 + index * 16;
    if (String.fromCharCode(...copy.subarray(record, record + 4)) === 'OS/2') {
      view.setUint16(view.getUint32(record + 8) + 8, fsType);
    }
  }
  return copy;
}
