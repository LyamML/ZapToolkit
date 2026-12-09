import type { RedactDocumentSummary } from '../../engines/pdf/redact/PdfRedactDocument';
import { messages } from './messages';
import { addQuery, addZones, emptyHistory, type RedactDraft, type ZoneItem } from './redactState';
import {
  confirmLines,
  fileSize,
  openFailureMessage,
  pageList,
  redactFailureText,
  resultLines,
} from './redactText';

const en = messages.en;
const fr = messages.fr;

function zone(id: string, page: number): ZoneItem {
  return { id, page, rect: { x0: 1, y0: 1, x1: 30, y1: 20 } };
}

function draftOf(pages: number[], text?: string): RedactDraft {
  let history = addZones(
    emptyHistory(),
    pages.map((page, index) => zone(`z${String(index)}`, page)),
  );
  if (text !== undefined) {
    history = addQuery(history, { text, matchCase: false, keptPages: [] });
  }
  return history.present;
}

const SUMMARY: RedactDocumentSummary = {
  pageCount: 4,
  annotations: false,
  form: false,
  signed: false,
};

describe('pageList', () => {
  it('numbers from 1, joins with "and" and folds runs', () => {
    expect(pageList([0], en)).toBe('1');
    expect(pageList([3, 0], en)).toBe('1 and 4');
    expect(pageList([0, 3, 5], en)).toBe('1, 4 and 6');
    expect(pageList([1, 2, 3, 4], en)).toBe('2\u00a0to\u00a05');
    expect(pageList([0, 1, 2, 5, 7], fr)).toBe('1\u00a0à\u00a03, 6 et 8');
    expect(pageList([], en)).toBe('');
  });
});

describe('confirmation', () => {
  it('says what goes, what the pages lose and that the original stays (§ 2.1)', () => {
    const lines = confirmLines(fr, draftOf([0, 0, 0, 3]), SUMMARY);
    expect(lines).toEqual([
      'Les 4 zones deviennent noires, et ce qu’elles couvrent est retiré du fichier. On ne pourra pas revenir en arrière dans le nouveau fichier.',
      'Les pages 1 et 4 sont refaites en image\u00a0: le texte ne se sélectionnera plus. Les pages 2 et 3 ne changent pas.',
      'Ton fichier d’origine reste tel quel\u00a0: Zap en crée un nouveau.',
    ]);
  });

  it('is in the singular for one zone and one page', () => {
    const lines = confirmLines(en, draftOf([1]), SUMMARY);
    expect(lines[0]).toMatch(/^The zone turns black/);
    expect(lines[1]).toBe(
      'Page 2 is redrawn as an image: the text can no longer be selected. Pages 1, 3 and 4 do not change.',
    );
  });

  it('does not list many untouched pages, nor claims some when there are none', () => {
    const many = confirmLines(en, draftOf([0]), { ...SUMMARY, pageCount: 40 });
    expect(many[1]).toContain('The other pages do not change.');
    const all = confirmLines(en, draftOf([0, 1]), { ...SUMMARY, pageCount: 2 });
    expect(all[1]).toBe('All the pages are redrawn as images: the text can no longer be selected.');
  });

  it('adds the form, comments and signature lines when the document has them (E7)', () => {
    const lines = confirmLines(en, draftOf([0]), {
      ...SUMMARY,
      annotations: true,
      signed: true,
    });
    expect(lines).toContain('Form fields and comments are removed.');
    expect(lines).toContain('The electronic signature is removed.');
    expect(confirmLines(en, draftOf([0]), { ...SUMMARY, form: true })).toContain(
      'Form fields and comments are removed.',
    );
  });
});

describe('result', () => {
  const pages = [
    { page: 0, dpi: 200, filter: 'FlateDecode' as const },
    { page: 3, dpi: 120.4, filter: 'DCTDecode' as const },
  ];

  it('lists each check, the pages in image and the low resolution (E5)', () => {
    const lines = resultLines(fr, draftOf([0, 3], 'Moreau'), { pages, kept: [] }, 4);
    expect(lines.checks).toEqual([
      '«\u00a0Moreau\u00a0» retiré du texte du fichier',
      'Aucun texte sous les 2 zones',
      'Métadonnées, commentaires et pièces jointes retirés',
    ]);
    expect(lines.notes).toEqual([
      'Pages 1 et 4 en image. Pages 2 et 3 inchangées, leur texte reste sélectionnable.',
      'Page 4 rendue à 120 ppp.',
    ]);
    expect(lines.warnings).toEqual([]);
  });

  it('says what was left on purpose (A2) and what is simply elsewhere', () => {
    const lines = resultLines(
      en,
      draftOf([0], 'Moreau'),
      {
        pages: [pages[0] ?? { page: 0, dpi: 200, filter: 'FlateDecode' as const }],
        kept: [
          { text: 'Moreau', pages: [2], deliberate: true },
          { text: 'Lyon', pages: [1, 3], deliberate: false },
        ],
      },
      4,
    );
    // The note is part of the check line: no second sentence for the same text.
    expect(lines.notes.join(' ')).not.toContain('left on purpose, page 3');
    expect(lines.warnings).toEqual([
      '“Lyon” is still in the pages you did not redact: pages 2 and 4',
    ]);
  });
});

describe('an unticked occurrence (A2)', () => {
  it('is named on the check line even when its page is redrawn anyway', () => {
    const draft = addQuery(addZones(emptyHistory(), [zone('a', 0), zone('b', 2)]), {
      text: 'Moreau',
      matchCase: false,
      keptPages: [2],
    }).present;
    const lines = resultLines(
      en,
      draft,
      {
        pages: [
          { page: 0, dpi: 200, filter: 'FlateDecode' as const },
          { page: 2, dpi: 200, filter: 'FlateDecode' as const },
        ],
        kept: [],
      },
      4,
    );
    expect(lines.checks[0]).toBe(
      '“Moreau” removed from the file’s text, except page 3 (left on purpose)',
    );
  });
});

describe('failures', () => {
  it('names an image left under a zone, and a page that came out blank', () => {
    expect(
      redactFailureText(en, {
        code: 'verification-failed',
        problems: [{ kind: 'part-left', part: 'drawings' }],
      }).details,
    ).toEqual(['An image or a drawing under a zone is still in the file.']);
    expect(redactFailureText(en, { code: 'render-failed', problems: [] }).message).toContain(
      'blank',
    );
  });

  it('says the document is gone when the worker lost it', () => {
    expect(redactFailureText(en, { code: 'no-document' }).message).toBe(
      'The document was lost. Open it again. Nothing was saved.',
    );
    expect(openFailureMessage(en, { code: 'no-document' }, 'a.pdf')).toBe(
      'The document was lost. Open it again. Nothing was saved.',
    );
  });

  it('gives the messages of the editor for a file that does not open (E1 to E3)', () => {
    expect(openFailureMessage(en, { code: 'encrypted', fileName: 'a.pdf' }, 'a.pdf')).toBe(
      '“a.pdf” is protected by a password. Remove the protection, then try again.',
    );
    expect(openFailureMessage(en, { code: 'file-too-large', fileName: 'a.pdf' }, 'a')).toBe(
      'This PDF is over 100 MB.',
    );
    expect(openFailureMessage(en, { code: 'too-many-pages', fileName: undefined }, 'a')).toBe(
      'This PDF has more than 500 pages.',
    );
    expect(openFailureMessage(en, { code: 'unreadable', fileName: undefined }, 'a')).toBe(
      'This PDF is damaged: Zap cannot read it.',
    );
    expect(openFailureMessage(en, { code: 'timeout', kind: 'open' }, 'a')).toBe(
      'This PDF is too heavy to be redacted here.',
    );
    expect(openFailureMessage(en, undefined, 'a')).toBe('This file is not a readable PDF.');
  });

  it('shows what the check found when it fails (E6), page numbers from 1', () => {
    const text = redactFailureText(fr, {
      code: 'verification-failed',
      problems: [
        { kind: 'text-left', text: 'Moreau', page: 1 },
        { kind: 'text-left', text: 'Lyon', page: undefined },
        { kind: 'page-not-image', page: 0 },
        { kind: 'zone-not-black', page: 2 },
        { kind: 'several-revisions' },
        { kind: 'orphan-objects' },
        { kind: 'undecodable-stream' },
        { kind: 'part-left', part: 'metadata' },
      ],
    });
    expect(text.message).toBe(
      'La vérification a trouvé du texte qui aurait dû disparaître. Rien n’a été enregistré.',
    );
    expect(text.details[0]).toBe('«\u00a0Moreau\u00a0» encore présent, page 2');
    expect(text.details[1]).toBe('«\u00a0Lyon\u00a0» encore dans le fichier');
    expect(text.details).toHaveLength(8);
  });

  it('says when a page is too heavy (E5) or could not be drawn', () => {
    expect(redactFailureText(en, { code: 'timeout', kind: 'redact' }).message).toContain(
      'too heavy',
    );
    expect(redactFailureText(en, { code: 'too-complex', problems: [] }).message).toContain(
      'too heavy',
    );
    expect(redactFailureText(en, { code: 'render-failed', problems: [] }).message).toBe(
      'A page could not be drawn, or came out blank. Nothing was saved.',
    );
    expect(redactFailureText(en, undefined).message).toBe(
      'The redaction failed. Nothing was saved.',
    );
  });
});

describe('fileSize', () => {
  it('writes a size in the units of the language', () => {
    expect(fileSize(500, 'en')).toBe('500\u00a0B');
    expect(fileSize(412 * 1024, 'fr')).toBe('412\u00a0Ko');
    expect(fileSize(1.3 * 1024 * 1024, 'fr')).toBe('1,3\u00a0Mo');
    expect(fileSize(1.3 * 1024 * 1024, 'en')).toBe('1.3\u00a0MB');
  });
});
