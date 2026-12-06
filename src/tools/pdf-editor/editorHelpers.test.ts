import {
  baseName,
  bytesOfDataUrl,
  gestureOf,
  inDialog,
  isTyping,
  pngSize,
  sampleColour,
  stepZoom,
} from './editorHelpers';
import type { AnnotateSettings } from './editorTypes';

const ANNOTATE: AnnotateSettings = {
  tool: 'highlight',
  shape: 'square',
  colour: '#ffd500',
  opacity: 0.5,
  width: 2,
};

describe('editorHelpers', () => {
  it('steps the zoom up and down, and stops at the ends', () => {
    expect(stepZoom(1, 1)).toBe(1.25);
    expect(stepZoom(1, -1)).toBe(0.75);
    expect(stepZoom(0.9, -1)).toBe(0.75);
    expect(stepZoom(3, 1)).toBe(3);
    expect(stepZoom(0.5, -1)).toBe(0.5);
  });

  it('tells a field from the page, and a dialog from the rest', () => {
    const input = document.createElement('input');
    const button = document.createElement('button');
    expect(isTyping(input)).toBe(true);
    expect(isTyping(button)).toBe(false);
    expect(isTyping(null)).toBe(false);

    expect(inDialog(button)).toBe(false);
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    dialog.append(button);
    document.body.append(dialog);
    expect(inDialog(button)).toBe(true);
    expect(inDialog(document.body)).toBe(true);
    dialog.remove();
    expect(inDialog(document.body)).toBe(false);
  });

  it('names the file without its extension', () => {
    expect(baseName('Devis.PDF')).toBe('Devis');
    expect(baseName('.pdf')).toBe('document');
  });

  it('gives each tool its gesture', () => {
    expect(gestureOf('select', ANNOTATE)).toBe('select');
    expect(gestureOf('whiteout', ANNOTATE)).toBe('rect');
    expect(gestureOf('addText', ANNOTATE)).toBe('click');
    expect(gestureOf('annotate', ANNOTATE)).toBe('rect');
    expect(gestureOf('annotate', { ...ANNOTATE, tool: 'ink' })).toBe('ink');
    expect(gestureOf('annotate', { ...ANNOTATE, tool: 'note' })).toBe('click');
    expect(gestureOf('annotate', { ...ANNOTATE, tool: 'shape', shape: 'arrow' })).toBe('line');
    expect(gestureOf('annotate', { ...ANNOTATE, tool: 'shape' })).toBe('rect');
  });

  it('reads the bytes and the size of a PNG data URL', () => {
    const header = new Uint8Array(24);
    new DataView(header.buffer).setUint32(16, 600);
    new DataView(header.buffer).setUint32(20, 200);
    const url = `data:image/png;base64,${btoa(String.fromCharCode(...header))}`;
    const bytes = bytesOfDataUrl(url);
    expect(bytes).toEqual(header);
    expect(pngSize(bytes)).toEqual({ width: 600, height: 200 });
    expect(pngSize(new Uint8Array(4))).toEqual({ width: 1, height: 1 });
  });

  it('takes white for the background when the page is not drawn', () => {
    expect(sampleColour(null, undefined, { x0: 0, y0: 0, x1: 1, y1: 1 })).toEqual([1, 1, 1]);
  });
});
