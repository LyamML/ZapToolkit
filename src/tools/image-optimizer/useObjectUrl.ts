import { useEffect, useRef } from 'react';

/**
 * Shows bytes or a file in an `<img>` through a `blob:` address, made when they change and
 * freed when they change again or the image goes: the picture stays in this tab's memory.
 * The address is set on the element directly, so a render never makes one for nothing.
 */
export function useBlobImage(
  data: Blob | Uint8Array | undefined,
  type = '',
): React.RefObject<HTMLImageElement | null> {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const element = image.current;
    if (data === undefined || element === null) {
      return undefined;
    }
    const blob = data instanceof Blob ? data : new Blob([data as BlobPart], { type });
    const address = URL.createObjectURL(blob);
    element.src = address;
    return () => {
      element.removeAttribute('src');
      URL.revokeObjectURL(address);
    };
  }, [data, type]);
  return image;
}
