/**
 * The path of a content stream within a page: `''` for the page content, then one segment per
 * Form XObject call, `name@operation`, so two calls of the same XObject have two paths (each
 * can change on its own). Names are URI-encoded: a PDF name may hold `/` or `@`.
 */
export interface StreamSegment {
  /** Name of the XObject in the resources of the calling stream. */
  readonly name: string;
  /** Index of the `Do` operation in the calling stream. */
  readonly op: number;
}

export function childPath(parent: string, name: string, op: number): string {
  const segment = `${encodeURIComponent(name)}@${String(op)}`;
  return parent === '' ? segment : `${parent}/${segment}`;
}

export function segmentsOf(path: string): StreamSegment[] {
  if (path === '') {
    return [];
  }
  return path.split('/').map((segment) => {
    const at = segment.lastIndexOf('@');
    return {
      name: decodeURIComponent(at < 0 ? segment : segment.slice(0, at)),
      op: at < 0 ? -1 : Number(segment.slice(at + 1)),
    };
  });
}

/** The path of the stream that calls this one; `''` for a stream the page calls. */
export function parentPath(path: string): string {
  const at = path.lastIndexOf('/');
  return at < 0 ? '' : path.slice(0, at);
}
