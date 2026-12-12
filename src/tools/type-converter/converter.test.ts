// @vitest-environment node
import { unzipSync } from 'fflate';
import { describe, expect, it, vi } from 'vitest';

import {
  failureText,
  languageName,
  lossParts,
  savedFile,
  shownNames,
  writesClasses,
  ZIP_NAME,
} from './converter';
import { openConverterFiles, sourceOfName } from './openFiles';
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
    expect(failureText({ code: 'too-large', bytes: 3 * 1024 * 1024 }, en, 'en', 'JSON')).toMatch(
      /^This text weighs 3(\.0)? MB: Zap stops at 2 MB\.$/,
    );
    expect(failureText({ code: 'too-large', bytes: 3 * 1024 * 1024 }, fr, 'fr', 'JSON')).toContain(
      ' : Zap s’arrête à 2 Mo.',
    );
    expect(failureText({ code: 'too-deep' }, en, 'en', 'JSON')).toBe(
      'This JSON is nested more than 64 levels deep.',
    );
    expect(failureText({ code: 'too-many-classes', count: 600 }, fr, 'fr', 'Java')).toBe(
      'Ce Java donnerait plus de 500 classes.',
    );
    expect(failureText({ code: 'too-many-fields', count: 3000 }, en, 'en', 'TypeScript')).toBe(
      'This TypeScript would give more than 2,000 fields.',
    );
    expect(failureText({ code: 'output-too-large', bytes: 6e6 }, en, 'en', 'Java')).toBe(
      'This Java would give more than 5 MB of code.',
    );
    expect(failureText({ code: 'timeout', kind: 'convert' }, en, 'en', 'JSON')).toBe(
      en.failures.timeout,
    );
    expect(failureText({ code: 'not-text' }, en, 'en', 'JSON')).toBe(en.failures.notText);
    expect(failureText({ code: 'first-only' }, en, 'en', 'JSON')).toBe(en.failures.firstOnly);
    expect(failureText({ code: 'no-worker' }, en, 'en', 'JSON')).toBe(en.failures.noWorker);
    expect(failureText({ code: 'worker-failed' }, en, 'en', 'JSON')).toBe(en.failures.workerFailed);
  });

  it('names the language read when it finds no class or cannot load', () => {
    expect(failureText({ code: 'no-declaration' }, en, 'en', 'Java')).toBe(
      'No class found in this Java.',
    );
    expect(failureText({ code: 'no-declaration' }, fr, 'fr', 'TypeScript')).toBe(
      'Aucun type trouvé dans ce TypeScript.',
    );
    expect(failureText({ code: 'reader-unavailable' }, fr, 'fr', 'TypeScript')).toBe(
      'Le lecteur TypeScript n’a pas pu se charger.',
    );
    expect(
      failureText({ code: 'invalid-source', position: { line: 1, column: 1 } }, en, 'en', 'Java'),
    ).toBe('');
  });

  it('tells why a JSON Schema cannot be read (lot 3)', () => {
    expect(failureText({ code: 'invalid-schema' }, en, 'en', 'JSON Schema')).toBe(
      'This JSON Schema cannot be read.',
    );
    expect(failureText({ code: 'invalid-schema', name: 'strng' }, fr, 'fr', 'JSON Schema')).toBe(
      'Type inconnu dans ce schéma JSON\u00a0: strng.',
    );
    expect(failureText({ code: 'too-complex' }, fr, 'fr', 'JSON Schema')).toBe(
      'Ce schéma JSON se déplie en types trop grands pour être écrits.',
    );
    expect(failureText({ code: 'invalid-schema' }, fr, 'fr', 'JSON Schema')).toBe(
      'Ce schéma JSON est illisible.',
    );
    expect(failureText({ code: 'no-declaration' }, fr, 'fr', 'JSON Schema')).toBe(
      'Aucun type trouvé dans ce schéma JSON.',
    );
    expect(failureText({ code: 'reader-unavailable' }, fr, 'fr', 'JSON Schema')).toBe(
      'Le lecteur de schéma JSON n’a pas pu se charger.',
    );
    expect(failureText({ code: 'too-many-classes', count: 501 }, fr, 'fr', 'JSON Schema')).toBe(
      'Ce schéma JSON donnerait plus de 500 classes.',
    );
    expect(
      fr.status.read('JSON Schema', { class: 1, record: 0, interface: 0, type: 0, enum: 0 }),
    ).toBe('Schéma JSON lu · 1 classe');
    expect(failureText({ code: 'no-declaration' }, en, 'en', 'JSON Schema')).toBe(
      'No type found in this JSON Schema.',
    );
    expect(failureText({ code: 'too-deep' }, fr, 'fr', 'JSON Schema')).toBe(
      'Ce schéma JSON est imbriqué sur plus de 64 niveaux.',
    );
  });

  it('says nothing for what a banner or nothing tells', () => {
    expect(failureText({ code: 'empty' }, en, 'en', 'JSON')).toBe('');
    expect(failureText({ code: 'superseded' }, en, 'en', 'JSON')).toBe('');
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
      source: 'json',
      losses: [],
      typeNames: [],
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
      source: 'json',
      losses: [],
      typeNames: [],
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
    expect(open.replaceText).toHaveBeenCalledWith('{"a": 1}', 'json');
    expect(open.showNotice).toHaveBeenCalledWith({ code: 'first-only' });
  });

  it('takes the language from the extension, when it is one Zap reads', () => {
    expect(sourceOfName('a.json')).toBe('json');
    expect(sourceOfName('Order.JAVA')).toBe('java');
    expect(sourceOfName('types.d.ts')).toBe('typescript');
    expect(sourceOfName('App.tsx')).toBe('typescript');
    expect(sourceOfName('order.schema.json')).toBe('json-schema');
    expect(sourceOfName('Order.Schema.JSON')).toBe('json-schema');
    expect(sourceOfName('model.py')).toBeUndefined();
    expect(sourceOfName('README')).toBeUndefined();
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

describe('losses', () => {
  it('groups what the code read loses', () => {
    expect(
      lossParts([
        { kind: 'method', name: 'run' },
        { kind: 'annotation', name: '@Data' },
        { kind: 'unsupported', name: 'Partial<User>' },
        { kind: 'unknown-type', name: 'Address' },
        { kind: 'generic', name: 'T' },
        { kind: 'unreadable', line: 12 },
      ]),
    ).toEqual({
      methods: ['run'],
      dropped: ['@Data', 'Partial<User>'],
      unknown: ['Address', 'T'],
      lines: [12],
      unfollowed: [],
      missing: [],
    });
  });

  it('groups what a JSON Schema loses (E11, E12)', () => {
    expect(
      lossParts([
        { kind: 'keyword', name: 'allOf' },
        { kind: 'unfollowed-ref', name: 'https://example.com/a.json' },
        { kind: 'missing-ref', name: '#/$defs/Missing' },
      ]),
    ).toEqual({
      methods: [],
      dropped: ['allOf'],
      unknown: [],
      lines: [],
      unfollowed: ['https://example.com/a.json'],
      missing: ['#/$defs/Missing'],
    });
    expect(en.losses.unfollowed(1)).toBe('Reference not followed: ');
    expect(fr.losses.unfollowed(2)).toBe('Références non suivies\u00a0: ');
    expect(en.losses.missing(1)).toBe('Reference not found: ');
    expect(fr.losses.missing(1)).toBe('Référence introuvable\u00a0: ');
  });

  it('shows three names, then how many more', () => {
    expect(shownNames(['a', 'b'])).toEqual({ shown: ['a', 'b'], more: 0 });
    expect(shownNames(['a', 'b', 'c', 'd', 'e'])).toEqual({ shown: ['a', 'b', 'c'], more: 2 });
    expect(en.losses.others(2)).toBe('and 2 more');
    expect(fr.losses.others(1)).toBe('et 1 autre');
  });

  it('tells the unreadable lines and the declarations read', () => {
    expect(en.losses.unreadable([14])).toBe('Line 14 could not be read, skipped.');
    expect(en.losses.unreadable([3, 9, 14])).toBe('Lines 3, 9 and 14 could not be read, skipped.');
    expect(fr.losses.unreadable([14])).toBe('Ligne 14 illisible, ignorée.');
    expect(fr.losses.unreadable([3, 9])).toBe('Lignes 3 et 9 illisibles, ignorées.');
    const counts = { class: 0, record: 2, interface: 0, type: 0, enum: 1 };
    expect(en.status.read('Java', counts)).toBe('Java read · 2 records, 1 enum');
    expect(fr.status.read('Java', { ...counts, record: 0, class: 1 })).toBe(
      'Java lu · 1 classe, 1 enum',
    );
  });

  it('names every language the detection knows', () => {
    expect(languageName('csharp')).toBe('C#');
    expect(languageName('typescript')).toBe('TypeScript');
  });
});
