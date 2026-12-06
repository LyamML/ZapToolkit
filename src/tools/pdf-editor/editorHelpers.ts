import type { Rect } from '../../engines/pdf/content/Geometry';
import type { EditorToolName } from './aliases';
import type { AnnotateSettings } from './editorTypes';
import { toScreen, type ViewTransform } from './geometry';
import type { Gesture } from './PageStage';

/** Zoom steps of the buttons and of Ctrl + / Ctrl −. */
export const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3] as const;
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 3;

/** The next zoom step up (`1`) or down (`-1`), or the same zoom at the end of the steps. */
export function stepZoom(current: number, by: 1 | -1): number {
  return by === 1
    ? (ZOOMS.find((value) => value > current + 0.001) ?? current)
    : ([...ZOOMS].reverse().find((value) => value < current - 0.001) ?? current);
}

/** Whether a key goes to a field the user types in (letters are not shortcuts there). */
export function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/** Whether a modal window is open, or the key comes from inside one: the page waits. */
export function inDialog(target: EventTarget | null): boolean {
  return (
    (target instanceof Element && target.closest('dialog[open]') !== null) ||
    document.querySelector('dialog[open]') !== null
  );
}

/** A file name without `.pdf`. */
export function baseName(name: string): string {
  return name.replace(/\.pdf$/i, '') || 'document';
}

/** What a press on the page does, from the tool in use. */
export function gestureOf(tool: EditorToolName, annotate: AnnotateSettings): Gesture {
  switch (tool) {
    case 'select':
      return 'select';
    case 'whiteout':
      return 'rect';
    case 'annotate':
      if (annotate.tool === 'ink') {
        return 'ink';
      }
      if (annotate.tool === 'note') {
        return 'click';
      }
      if (annotate.tool === 'shape') {
        return annotate.shape === 'line' || annotate.shape === 'arrow' ? 'line' : 'rect';
      }
      return 'rect';
    default:
      return 'click';
  }
}

/** Bytes of a PNG data URL (a signature drawn in the dialog). */
export function bytesOfDataUrl(url: string): Uint8Array {
  const binary = atob(url.slice(url.indexOf(',') + 1));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/** Size of a PNG from its header. */
export function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return bytes.length >= 24
    ? { width: view.getUint32(16), height: view.getUint32(20) }
    : { width: 1, height: 1 };
}

/** The colour of the page under a rectangle, read on the drawn canvas (the page background). */
export function sampleColour(
  canvas: HTMLCanvasElement | null,
  transform: ViewTransform | undefined,
  rect: Rect,
): readonly [number, number, number] {
  const context = canvas?.getContext('2d', { willReadFrequently: true });
  if (canvas === null || context === null || context === undefined || transform === undefined) {
    return [1, 1, 1];
  }
  const ratio = canvas.width / Math.max(1, canvas.clientWidth || canvas.width);
  const corners = [
    { x: rect.x0, y: rect.y0 },
    { x: rect.x1, y: rect.y0 },
    { x: rect.x0, y: rect.y1 },
    { x: rect.x1, y: rect.y1 },
  ].map((corner) => toScreen(transform, corner));
  const samples = corners.map((corner) => {
    const x = Math.min(canvas.width - 1, Math.max(0, Math.round(corner.x * ratio)));
    const y = Math.min(canvas.height - 1, Math.max(0, Math.round(corner.y * ratio)));
    const [r = 255, g = 255, b = 255] = context.getImageData(x, y, 1, 1).data;
    return [r, g, b] as const;
  });
  // The lightest corner: a corner on a line or a letter would darken the zone.
  const lightest = samples.reduce((best, sample) =>
    sample[0] + sample[1] + sample[2] > best[0] + best[1] + best[2] ? sample : best,
  );
  return [lightest[0] / 255, lightest[1] / 255, lightest[2] / 255];
}

/** The button of a tool in the toolbar, to give it the focus back. */
export function toolButton(tool: EditorToolName): HTMLButtonElement | null {
  return document.querySelector<HTMLButtonElement>(`.ed-tools .ed-tool[data-tool="${tool}"]`);
}
