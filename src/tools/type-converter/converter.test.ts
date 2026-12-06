// @vitest-environment node
import { unzipSync } from 'fflate';
import { describe, expect, it, vi } from 'vitest';

import { failureText, savedFile, writesClasses, ZIP_NAME } from './converter';
import { openConverterFiles } from './openFiles';
import { texts } from './texts';

const en = texts.en;
const fr = texts.fr;

describe('writesClasses', () => {
  it('counts classes for the object languages, types for the others', () => {
    expect(writesClasses('java')).toBe(true);
    expect(writesClasses('python')).toBe(true);
    expect(writesClasses('typescript')).toBe(false);
    expect(writesClasses('zod')).toBe(false);
  });
});

describe('failureText', () => {
  it('tells each failure in both languages', () => {
    expect(failureText({ code: 'too-large', bytes: 3 * 1024 * 1024 }, en, 'en')).toMatch(
      /^This text weighs 3(\.0)? MB: Zap stops at 2 MB\.$/,
    );
    expect(failureText({ code: 'too-large', bytes: 3 * 1024 * 1024 }, fr, 'fr')).toContain(
      ' : Zap s’arrête à 2 Mo.',
    );
    expect(failureText({ code: 'too-deep' }, en, 'en')).toBe(en.failures.tooDeep);
    expect(failureText({ code: 'too-many-classes', count: 600 }, fr, 'fr')).toBe(
      fr.failures.tooManyClasses,
    );
    expect(failureText({ code: 'too-many-fields', count: 3000 }, en, 'en')).toBe(
      en.failures.tooManyFields,
    );
    expect(failureText({ code: 'output-too-large', bytes: 6e6 }, en, 'en')).toBe(
      en.failures.outputTooLarge,
    );
    expect(failureText({ code: 'timeout', kind: 'convert' }, en, 'en')).toBe(en.failures.timeout);
    expect(failureText({ code: 'not-text' }, en, 'en')).toBe(en.failures.notText);
    expect(failureText({ code: 'first-only' }, en, 'en')).toBe(en.failures.firstOnly);
    expect(failureText({ code: 'no-worker' }, en, 'en')).toBe(en.failures.noWorker);
    expect(failureText({ code: 'worker-failed' }, en, 'en')).toBe(en.failures.workerFailed);
  });

  it('says nothing for what a banner or nothing tells', () => {
    expect(failureText({ code: 'empty' }, en, 'en')).toBe('');
    expect(failureText({ code: 'superseded' }, en, 'en')).toBe('');
  });
});

describe('texts', () => {
  it('counts classes, types and files', () => {
    expect(en.status.valid(1, true)).toBe('Valid JSON · 1 class');
    expect(en.status.valid(3, false)).toBe('Valid JSON · 3 types');
    expect(fr.status.valid(2, true)).toBe('JSON valide · 2 classes');
    expect(en.status.zip(1)).toBe('1 file in the ZIP');
    expect(fr.status.zip(4)).toBe('4 fichiers dans le ZIP');
    expect(en.outputLabel('Java')).toBe('Generated Java');
    expect(fr.outputLabel('Java')).toBe('Java généré');
    expect(en.copyFile('Root.java')).toBe('Copy Root.java');
  });
});

describe('savedFile', () => {
  it('saves one file under its own name, without its folders', () => {
    const saved = savedFile({
      target: 'java',
      types: 1,
      files: [{ name: 'com/example/Root.java', content: 'class Root {}' }],
    });
    expect(saved.name).toBe('Root.java');
    expect(saved.type).toBe('text/plain;charset=utf-8');
    expect(new TextDecoder().decode(saved.bytes)).toBe('class Root {}');
  });

  it('saves separate files in a ZIP, folders kept (A3)', () => {
    const saved = savedFile({
      target: 'java',
      types: 2,
      files: [
        { name: 'com/example/Root.java', content: 'class Root {}' },
        { name: 'com/example/Owner.java', content: 'class Owner {}' },
      ],
    });
    expect(saved.name).toBe(ZIP_NAME);
    expect(saved.type).toBe('application/zip');
    const entries = unzipSync(saved.bytes);
    expect(Object.keys(entries).sort()).toEqual([
      'com/example/Owner.java',
      'com/example/Root.java',
    ]);
  });
});

describe('openConverterFiles', () => {
  function target() {
    return { replaceText: vi.fn(), showNotice: vi.fn() };
  }

  it('opens the first file and says the others are ignored', async () => {
    const open = target();
    await openConverterFiles([new File(['{"a": 1}'], 'a.json'), new File(['{}'], 'b.json')], open);
    expect(open.replaceText).toHaveBeenCalledWith('{"a": 1}');
    expect(open.showNotice).toHaveBeenCalledWith({ code: 'first-only' });
  });

  it('opens one file without a notice, and nothing for no file', async () => {
    const open = target();
    await openConverterFiles([new File(['[]'], 'a.json')], open);
    await openConverterFiles([], open);
    expect(open.replaceText).toHaveBeenCalledTimes(1);
    expect(open.showNotice).not.toHaveBeenCalled();
  });

  it('refuses a file over 2 MB (E3)', async () => {
    const open = target();
    const big = new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'big.json');
    await openConverterFiles([big], open);
    expect(open.replaceText).not.toHaveBeenCalled();
    expect(open.showNotice).toHaveBeenCalledWith({ code: 'too-large', bytes: big.size });
  });

  it('refuses a file that is not a text (E7)', async () => {
    const open = target();
    await openConverterFiles([new File([new Uint8Array([0xff, 0xfe, 0x00])], 'x.bin')], open);
    expect(open.replaceText).not.toHaveBeenCalled();
    expect(open.showNotice).toHaveBeenCalledWith({ code: 'not-text' });
  });
});
