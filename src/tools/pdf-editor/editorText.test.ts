import type { Edit } from '../../engines/pdf/edit/EditPlan';
import {
  formatNumber,
  listOf,
  objectLabel,
  openFailureMessage,
  pageDescription,
  parseNumber,
  remnantsMessage,
  saveFailureMessage,
  toolHint,
  zapFamilyName,
} from './editorText';
import type { AnnotateSettings } from './editorTypes';
import { messages } from './messages';

const en = messages.en;
const fr = messages.fr;
const ANNOTATE: AnnotateSettings = {
  tool: 'highlight',
  shape: 'square',
  colour: '#ffd500',
  opacity: 0.5,
  width: 2,
};

describe('numbers', () => {
  it('writes a size the way each language does', () => {
    expect(formatNumber('fr', 10.5)).toBe('10,5');
    expect(formatNumber('en', 10.5)).toBe('10.5');
    expect(formatNumber('fr', 12)).toBe('12');
  });

  it('reads a number typed with a comma or a point, and refuses the rest', () => {
    expect(parseNumber('10,5')).toBe(10.5);
    expect(parseNumber(' 10.5 ')).toBe(10.5);
    expect(parseNumber('12.')).toBe(12);
    expect(parseNumber('')).toBeUndefined();
    expect(parseNumber('abc')).toBeUndefined();
    expect(parseNumber('1e5')).toBeUndefined();
  });
});

describe('fonts and pages', () => {
  it('names the free family that writes a text', () => {
    expect(zapFamilyName('serif')).toBe('Liberation Serif');
    expect(zapFamilyName('mono')).toBe('Liberation Mono');
  });

  it('names a known paper and its orientation next to the size', () => {
    expect(pageDescription(fr, 595, 842)).toBe('A4 portrait, 210 × 297\u00a0mm');
    expect(pageDescription(en, 842, 595)).toBe('A4 landscape, 297 × 210 mm');
    expect(pageDescription(en, 612, 792)).toBe('Letter portrait, 216 × 279 mm');
    expect(pageDescription(en, 300, 300)).toBe('106 × 106 mm');
  });
});

describe('failures', () => {
  it('says precisely why a PDF did not open', () => {
    expect(openFailureMessage(en, { code: 'encrypted', fileName: 'a.pdf' }, 'a.pdf')).toContain(
      '“a.pdf” is protected',
    );
    expect(openFailureMessage(en, { code: 'unreadable', fileName: undefined }, 'a.pdf')).toBe(
      en.unreadable,
    );
    expect(openFailureMessage(en, { code: 'too-complex', character: undefined }, 'a.pdf')).toBe(
      en.tooComplex,
    );
    expect(openFailureMessage(en, { code: 'timeout', kind: 'open' }, 'a.pdf')).toBe(en.tooHeavy);
    expect(openFailureMessage(en, { code: 'worker-failed' }, 'a.pdf')).toBe(en.workerFailed);
    expect(openFailureMessage(en, { code: 'too-many-pages', fileName: undefined }, 'a')).toBe(
      en.tooManyPages,
    );
    expect(openFailureMessage(en, undefined, 'a.pdf')).toBe(en.notAPdf);
  });

  it('says precisely why a save failed', () => {
    const save = (failure: Parameters<typeof saveFailureMessage>[1]): string =>
      saveFailureMessage(fr, failure);
    expect(save({ code: 'unsupported-character', character: '€' })).toBe(
      'Aucune police ne sait écrire «\u00a0€\u00a0».',
    );
    expect(save({ code: 'not-replaceable', character: undefined })).toBe(fr.notReplaceableSave);
    expect(save({ code: 'too-complex', character: undefined })).toBe(fr.tooComplex);
    expect(save({ code: 'verification-failed', character: undefined })).toBe(fr.saveFailed);
    expect(save({ code: 'image-not-erasable', character: undefined })).toBe(fr.imageNotErasable);
    expect(save({ code: 'font-unavailable', character: undefined })).toBe(fr.fontNotLoaded);
    expect(save({ code: 'timeout', kind: 'save' })).toBe(fr.tooHeavy);
    expect(save({ code: 'worker-failed' })).toBe(fr.workerFailed);
    expect(save({ code: 'unsupported-character', character: undefined })).toBe(fr.saveFailed);
    expect(save(undefined)).toBe(fr.saveFailed);
  });

  it('lists where a removed word is still found', () => {
    expect(remnantsMessage(en, [])).toBeUndefined();
    expect(remnantsMessage(en, ['bookmarks'])).toBe(
      'A removed word is still in the bookmarks of the file.',
    );
    expect(remnantsMessage(fr, ['properties', 'metadata', 'attachments'])).toBe(
      'Un mot retiré reste dans les propriétés, les métadonnées et les fichiers joints du fichier.',
    );
    expect(listOf(en, [])).toBe('');
  });
});

describe('hints and labels', () => {
  it('gives each annotation its own hint', () => {
    expect(toolHint(en, 'annotate', { ...ANNOTATE, tool: 'underline' }, false)).toBe(
      en.hintAnnotateUnderline,
    );
    expect(toolHint(en, 'annotate', { ...ANNOTATE, tool: 'strike' }, false)).toBe(
      en.hintAnnotateStrike,
    );
    expect(toolHint(en, 'annotate', ANNOTATE, false)).toBe(en.hintAnnotateHighlight);
    expect(toolHint(en, 'annotate', { ...ANNOTATE, tool: 'ink' }, false)).toBe(en.hintAnnotateDraw);
    expect(toolHint(en, 'annotate', { ...ANNOTATE, tool: 'shape' }, false)).toBe(
      en.hintAnnotateShape,
    );
    expect(toolHint(en, 'annotate', { ...ANNOTATE, tool: 'note' }, false)).toBe(
      en.hintAnnotateNote,
    );
    expect(toolHint(en, 'image', ANNOTATE, true)).toBe(en.hintPlace);
    for (const tool of [
      'select',
      'replace',
      'addText',
      'image',
      'signature',
      'whiteout',
      'fill',
    ] as const) {
      expect(toolHint(en, tool, ANNOTATE, false)).not.toBe('');
    }
  });

  it('names each placed object', () => {
    const style = {
      font: { kind: 'document', fontKey: 'F1' },
      size: 10,
      colour: [0, 0, 0],
    } as const;
    const rect = { x0: 0, y0: 0, x1: 10, y1: 10 };
    const edits: Edit[] = [
      {
        kind: 'text',
        id: 'a',
        page: 0,
        origin: { x: 0, y: 0 },
        text: `${'x'.repeat(50)}\nb`,
        style,
      },
      {
        kind: 'replace',
        id: 'b',
        page: 0,
        glyphIds: [],
        text: '1250',
        origin: { x: 0, y: 0 },
        angle: 0,
        style,
      },
      {
        kind: 'image',
        id: 'c',
        page: 0,
        rect,
        format: 'png',
        bytes: new Uint8Array(),
        rotation: 0,
        opacity: 1,
        signature: true,
      },
      {
        kind: 'image',
        id: 'd',
        page: 0,
        rect,
        format: 'png',
        bytes: new Uint8Array(),
        rotation: 0,
        opacity: 1,
        signature: false,
      },
      { kind: 'whiteout', id: 'e', page: 0, rect, colour: [1, 1, 1] },
      {
        kind: 'annotation',
        id: 'f',
        page: 0,
        type: 'note',
        rect,
        colour: [1, 1, 0],
        opacity: 1,
        width: 1,
      },
    ];
    expect(edits.map((edit) => objectLabel(fr, edit))).toEqual([
      `Texte ajouté\u00a0: «\u00a0${'x'.repeat(40)}…\u00a0»`,
      'Texte remplacé\u00a0: «\u00a01250\u00a0»',
      'Signature',
      'Image',
      'Zone de blanc correcteur',
      'Commentaire',
    ]);
  });
});
