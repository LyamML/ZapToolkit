import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { forgedPng } from '../../engines/image/forgedFiles';
import { DEFAULT_START, presetOf } from './aliases';
import {
  EncoderSession,
  isCurrent,
  isSavable,
  swapPlan,
  type EncoderState,
  type EncodingRequester,
} from './EncoderSession';
import { InProcessEncoding } from './testWorker';
import { EncodingWorkerError } from '../../workers/EncodingWorkerClient';

const EXAMPLE = 'Café crème à 2 € ✓';
const EXAMPLE_B64 = 'Q2Fmw6kgY3LDqG1lIMOgIDIg4oKsIOKckw==';

/** Lets the pause in typing pass and the in-process worker answer. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 120));
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
}

function session(start = DEFAULT_START, worker: EncodingRequester = new InProcessEncoding()) {
  const created = new EncoderSession(worker, start);
  created.start();
  return created;
}

function outputText(state: EncoderState): string | undefined {
  return state.output?.kind === 'text' ? state.output.text : undefined;
}

describe('EncoderSession', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens on the example, already encoded (2.1 step 1)', async () => {
    const encoder = session();
    await settle();
    const state = encoder.getState();
    expect(state.text).toBe(EXAMPLE);
    expect(outputText(state)).toBe(EXAMPLE_B64);
    expect(state.output).toMatchObject({ stats: { inputBytes: 25, outputChars: 36 } });
    expect(isCurrent(state)).toBe(true);
  });

  it('computes again after a pause in typing (2.1 step 3)', async () => {
    const worker = new InProcessEncoding();
    const encoder = session(DEFAULT_START, worker);
    await settle();
    vi.useFakeTimers();
    encoder.setText('f');
    encoder.setText('fo');
    expect(encoder.getState().pending).toBe(true);
    await vi.advanceTimersByTimeAsync(100);
    vi.useRealTimers();
    await settle();
    expect(outputText(encoder.getState())).toBe('Zm8=');
    expect(worker.requests).toHaveLength(2);
  });

  it('computes again when an option changes (2.1 step 4)', async () => {
    const encoder = session();
    encoder.setText('??>');
    encoder.setOptions('base64', { urlSafe: true });
    await settle();
    expect(outputText(encoder.getState())).toBe('Pz8-');
    encoder.setOptions('hex', { upper: true });
    expect(encoder.getState().options.hex.upper).toBe(true);
  });

  it('replaces the example by the example of a new coding, never a text typed (A1)', async () => {
    const encoder = session();
    encoder.setCodec('url');
    await settle();
    expect(encoder.getState().text).toContain('lyamml.fr');
    encoder.setText('mine');
    encoder.setCodec('hex');
    await settle();
    expect(encoder.getState().text).toBe('mine');
    expect(outputText(encoder.getState())).toBe('6d 69 6e 65');
  });

  it('keeps the options of each coding for the session (A1)', async () => {
    const encoder = session();
    encoder.setOptions('hex', { separator: 'none' });
    encoder.setCodec('hex');
    encoder.setCodec('binary');
    encoder.setCodec('hex');
    await settle();
    expect(outputText(encoder.getState())).toMatch(/^436166c3a9/u);
  });

  it('decodes by putting the output in the input, and back (A2)', async () => {
    const replaced: string[] = [];
    const encoder = session();
    encoder.onReplace((text) => replaced.push(text));
    await settle();
    encoder.swap();
    await settle();
    let state = encoder.getState();
    expect(state.direction).toBe('decode');
    expect(state.text).toBe(EXAMPLE_B64);
    expect(outputText(state)).toBe(EXAMPLE);
    expect(replaced).toEqual([EXAMPLE_B64]);
    // Still the example: another coding gives its own.
    expect(state.example).toBe(true);
    encoder.swap();
    await settle();
    state = encoder.getState();
    expect(state.direction).toBe('encode');
    expect(state.text).toBe(EXAMPLE);
  });

  it('changes only the direction when the output is broken or empty (A2)', async () => {
    const encoder = session(presetOf('base64:decode'));
    encoder.setText('Zm9v$');
    await settle();
    expect(encoder.getState().fault).toMatchObject({ code: 'invalid-char', char: '$' });
    expect(swapPlan(encoder.getState())).toEqual({ kind: 'direction' });
    encoder.swap();
    await settle();
    expect(encoder.getState()).toMatchObject({ direction: 'encode', text: 'Zm9v$' });
    encoder.clear();
    await settle();
    expect(swapPlan(encoder.getState())).toEqual({ kind: 'direction' });
  });

  it('opens the inverse aliases on their example (A2)', async () => {
    const octal = session(presetOf('octal:decode'));
    const points = session(presetOf('code-points:decode'));
    await settle();
    expect(octal.getState().text).toMatch(/^103 141 146 303 251/u);
    expect(outputText(octal.getState())).toBe(EXAMPLE);
    expect(points.getState().text).toMatch(/^U\+0043 U\+0061/u);
    expect(points.getState().output).toMatchObject({ stats: { codePoints: 18 } });
  });

  it('has no direction for ROT13: ⇄ puts the output back (A3)', async () => {
    const encoder = session(presetOf('rot13:encode'));
    encoder.setText('Hello é');
    await settle();
    expect(outputText(encoder.getState())).toBe('Uryyb é');
    encoder.swap();
    await settle();
    expect(encoder.getState()).toMatchObject({ direction: 'encode', text: 'Uryyb é' });
    expect(outputText(encoder.getState())).toBe('Hello é');
    encoder.setCodec('hex');
    encoder.setCodec('rot13');
    expect(encoder.getState().direction).toBe('encode');
  });

  it('turns a file into a data URI, its type read in the bytes (A4)', async () => {
    const encoder = session(presetOf('base64:encode:file-uri'));
    await settle();
    expect(encoder.getState().output).toBeUndefined();
    const png = forgedPng([]);
    encoder.openFile({ name: 'photo.jpg', bytes: png, type: 'image/jpeg' });
    await settle();
    expect(outputText(encoder.getState())).toMatch(/^data:image\/png;base64,iVBORw0KGgo/u);
    encoder.setOptions('base64', { dataUri: false });
    await settle();
    expect(outputText(encoder.getState())).toMatch(/^iVBORw0KGgo/u);
    encoder.clear();
    await settle();
    expect(encoder.getState()).toMatchObject({ file: undefined, output: undefined });
  });

  it('decodes a data URI to a file, and back to the file (A5)', async () => {
    const encoder = session(presetOf('base64:decode:file'));
    encoder.setText('data:image/jpeg;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAAD');
    await settle();
    const { output } = encoder.getState();
    expect(output).toMatchObject({
      kind: 'file',
      detected: { kind: 'png' },
      notes: [{ code: 'declared-type', declared: 'image/jpeg', detected: 'image/png' }],
    });
    encoder.swap();
    await settle();
    expect(encoder.getState().file).toMatchObject({ name: 'decoded.png', type: 'image/png' });
    expect(outputText(encoder.getState())).toMatch(/^iVBORw0KGgo/u);
    encoder.swap();
    await settle();
    expect(encoder.getState()).toMatchObject({ direction: 'decode' });
    expect(encoder.getState().pasted).toMatch(/^iVBORw0KGgo/u);
  });

  it('shows bytes that are not UTF-8 in hex and offers the File tab (E3, A6)', async () => {
    const encoder = session(presetOf('base64:decode'));
    encoder.setText('//79');
    await settle();
    expect(encoder.getState().output).toMatchObject({ kind: 'not-utf8', byte: 1, hex: 'ff fe fd' });
    expect(swapPlan(encoder.getState())).toEqual({ kind: 'direction' });
    encoder.viewAsFile();
    await settle();
    expect(encoder.getState()).toMatchObject({ tab: 'file', direction: 'decode', pasted: '//79' });
    expect(encoder.getState().output).toMatchObject({ kind: 'file', detected: undefined });
  });

  it('keeps the input of each tab apart, and the direction (A8)', async () => {
    const encoder = session();
    encoder.setText('Zm9v');
    encoder.setTab('file');
    encoder.swap();
    encoder.setText('Zg==');
    await settle();
    expect(encoder.getState().output).toMatchObject({ kind: 'file', tab: 'file' });
    encoder.setTab('text');
    await settle();
    expect(encoder.getState()).toMatchObject({
      text: 'Zm9v',
      pasted: 'Zg==',
      codec: 'base64',
      direction: 'decode',
    });
    expect(outputText(encoder.getState())).toBe('foo');
  });

  it('reads a text file without its BOM, refuses one that is not UTF-8 (A7, E11)', async () => {
    const encoder = session();
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, 0x61]);
    encoder.openFile({ name: 'a.txt', bytes, type: 'text/plain' });
    await settle();
    expect(encoder.getState().text).toBe('a');
    const latin = { name: 'b.txt', bytes: new Uint8Array([0x63, 0x61, 0x66, 0xe9]), type: '' };
    encoder.openFile(latin);
    expect(encoder.getState()).toMatchObject({
      text: 'a',
      notice: { code: 'not-utf8-file', file: latin },
    });
    encoder.setFile(latin);
    await settle();
    expect(encoder.getState()).toMatchObject({ tab: 'file', direction: 'encode', file: latin });
    expect(outputText(encoder.getState())).toBe('Y2Fm6Q==');
  });

  it('shows nothing for an empty input (E1)', async () => {
    const encoder = session();
    encoder.clear();
    await settle();
    const state = encoder.getState();
    expect(state).toMatchObject({ text: '', output: undefined, fault: undefined });
    expect(isSavable(state)).toBe(false);
  });

  it('keeps the last valid output, greyed, while the input is broken (E2)', async () => {
    const encoder = session(presetOf('base64:decode'));
    await settle();
    encoder.setText('Q2Fmw6kgY3L$qG1lIMOgIDIg4oKsIOKckw==');
    await settle();
    await new Promise((resolve) => setTimeout(resolve, 150));
    await settle();
    const state = encoder.getState();
    expect(state.stale).toBe(true);
    expect(state.fault).toEqual({ code: 'invalid-char', offset: 11, position: 12, char: '$' });
    expect(outputText(state)).toBe(EXAMPLE);
    expect(isCurrent(state)).toBe(false);
    expect(isSavable(state)).toBe(true);
  });

  it('refuses files and pastes past their limits without taking them (E4, E5)', () => {
    const encoder = session();
    encoder.openFile({ name: 'big.txt', bytes: new Uint8Array(10 * 1024 * 1024 + 1), type: '' });
    expect(encoder.getState()).toMatchObject({
      text: EXAMPLE,
      notice: { code: 'too-large', limit: 10 * 1024 * 1024, file: true },
    });
    encoder.setFile({ name: 'big.bin', bytes: new Uint8Array(20 * 1024 * 1024 + 1), type: '' });
    expect(encoder.getState()).toMatchObject({
      tab: 'text',
      notice: { code: 'too-large', limit: 20 * 1024 * 1024 },
    });
    encoder.refusePaste(12_000_000);
    expect(encoder.getState().notice).toMatchObject({ bytes: 12_000_000, file: false });
    encoder.dismissNotice();
    expect(encoder.getState().notice).toBeUndefined();
  });

  it('says when the worker gave no result (E9, E10)', async () => {
    const failing: EncodingRequester = {
      request: () => Promise.reject(new EncodingWorkerError({ code: 'timeout', kind: 'run' })),
    };
    const encoder = session(DEFAULT_START, failing);
    await settle();
    expect(encoder.getState().notice).toEqual({ code: 'timeout', kind: 'run' });
    const broken = session(DEFAULT_START, { request: () => Promise.reject(new Error('x')) });
    await settle();
    expect(broken.getState().notice).toEqual({ code: 'worker-failed' });
  });

  it('drops an answer that came too late', async () => {
    let answer: (() => void) | undefined;
    const slow: EncodingRequester = {
      request: (body) =>
        new Promise((resolve) => {
          answer = () => {
            resolve({
              kind: 'text',
              text: body.input.kind,
              notes: [],
              stats: {
                inputChars: 0,
                inputBytes: 0,
                outputChars: 0,
                outputBytes: 0,
              },
            });
          };
        }),
    };
    const encoder = session(DEFAULT_START, slow);
    const first = answer;
    encoder.setCodec('hex');
    first?.();
    await settle();
    expect(encoder.getState().output).toBeUndefined();
    encoder.dispose();
    answer?.();
    await settle();
    expect(encoder.getState().output).toBeUndefined();
  });

  it('follows another alias, and keeps a text typed (applyStart)', async () => {
    const encoder = session();
    encoder.applyStart(presetOf('hex:decode') ?? DEFAULT_START);
    await settle();
    expect(encoder.getState().text).toMatch(/^43 61 66/u);
    encoder.setText('Zg');
    encoder.applyStart(DEFAULT_START);
    expect(encoder.getState().text).toBe('Zg');
    encoder.loadExample();
    expect(encoder.getState()).toMatchObject({ text: EXAMPLE, example: true });
  });

  it('keeps nothing in the browser (§ 5)', async () => {
    const encoder = session();
    encoder.setText('secret token');
    await settle();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('reads `+` back as itself after the whole-address mode, as a space after Form (A2)', async () => {
    const encoder = session(presetOf('url:encode') ?? DEFAULT_START);
    await settle();
    encoder.setText('a+b c');
    encoder.setOptions('url', { mode: 'uri' });
    await settle();
    expect(outputText(encoder.getState())).toBe('a+b%20c');
    encoder.swap();
    await settle();
    expect(outputText(encoder.getState())).toBe('a+b c');
    encoder.swap();
    encoder.setOptions('url', { mode: 'form' });
    await settle();
    expect(outputText(encoder.getState())).toBe('a%2Bb+c');
    encoder.swap();
    await settle();
    expect(outputText(encoder.getState())).toBe('a+b c');
  });

  it('brings the direction back with the text when a swap is undone, and again on redo', async () => {
    const encoder = session();
    await settle();
    encoder.swap();
    await settle();
    expect(encoder.getState()).toMatchObject({ direction: 'decode', text: EXAMPLE_B64 });
    // Ctrl Z in the field gives the old text back to the session.
    encoder.setText(EXAMPLE);
    expect(encoder.getState()).toMatchObject({ direction: 'encode', text: EXAMPLE });
    await settle();
    expect(outputText(encoder.getState())).toBe(EXAMPLE_B64);
    // Ctrl Y (or Ctrl Shift Z) gives the swap again.
    encoder.setText(EXAMPLE_B64);
    expect(encoder.getState()).toMatchObject({ direction: 'decode', text: EXAMPLE_B64 });
    await settle();
    expect(outputText(encoder.getState())).toBe(EXAMPLE);
  });

  it('brings the tab, coding and direction back when the example from the help is undone', async () => {
    const encoder = session(presetOf('hex:decode') ?? DEFAULT_START);
    await settle();
    encoder.setText('41 42');
    await settle();
    const replaced: string[] = [];
    encoder.onReplace((text) => replaced.push(text));
    encoder.loadExample();
    expect(replaced).toEqual([encoder.getState().text]);
    // Ctrl Z in the field: the text typed before, in the same coding and direction.
    encoder.setText('41 42');
    expect(encoder.getState()).toMatchObject({
      tab: 'text',
      codec: 'hex',
      direction: 'decode',
      text: '41 42',
      example: false,
    });
  });

  it('does not write the example over the pasted Base64 of the File tab', async () => {
    const encoder = session(presetOf('base64:decode:file') ?? DEFAULT_START);
    await settle();
    encoder.setText('AAEC');
    const replaced: string[] = [];
    encoder.onReplace((text) => replaced.push(text));
    encoder.loadExample();
    // The text field shown before was the pasted Base64: no edit of it to undo.
    expect(replaced).toEqual([]);
    expect(encoder.getState()).toMatchObject({ tab: 'text', pasted: 'AAEC' });
  });

  it('opens the File tab of a decoding on the data URI of the example image (screen 6)', async () => {
    const encoder = session(presetOf('base64:decode:file') ?? DEFAULT_START);
    await settle();
    const png = forgedPng([]);
    encoder.loadPastedExample(png);
    await settle();
    const state = encoder.getState();
    expect(state.pasted).toMatch(/^data:image\/png;base64,iVBORw0KGgo/u);
    expect(state.output).toMatchObject({ kind: 'file', detected: { kind: 'png' } });
    // Something pasted already stays: the example never writes over it.
    encoder.setText('AAEC');
    encoder.loadPastedExample(png);
    expect(encoder.getState().pasted).toBe('AAEC');
  });

  it('refuses a file past its limit by its size, before reading it (E4, E5)', () => {
    const encoder = session(presetOf('base64:encode:file') ?? DEFAULT_START);
    expect(encoder.acceptsFileOf(20 * 1024 * 1024)).toBe(true);
    expect(encoder.acceptsFileOf(20 * 1024 * 1024 + 1)).toBe(false);
    expect(encoder.getState().notice).toMatchObject({
      code: 'too-large',
      bytes: 20 * 1024 * 1024 + 1,
      limit: 20 * 1024 * 1024,
      file: true,
    });
    encoder.setTab('text');
    expect(encoder.acceptsFileOf(11 * 1024 * 1024)).toBe(false);
    expect(encoder.getState().notice).toMatchObject({ limit: 10 * 1024 * 1024 });
  });

  it('keeps the direction when the same text is typed after other edits', async () => {
    const encoder = session();
    await settle();
    encoder.swap();
    encoder.setText('Zm8=');
    await settle();
    expect(encoder.getState().direction).toBe('decode');
  });
});
