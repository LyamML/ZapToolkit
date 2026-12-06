import type { Edit } from '../../engines/pdf/edit/EditPlan';
import type { RemnantPlace } from '../../engines/pdf/edit/RemnantFinder';
import type { ZapFamily } from '../../engines/pdf/fonts/FontChooser';
import type { Locale } from '../../app/i18n/Locale';
import type { PdfEditFailure } from '../../workers/pdfEditProtocol';
import type { EditorToolName } from './aliases';
import type { AnnotateSettings } from './editorTypes';
import type { EditorMessages } from './messages';

/** Texts of the editor built from its state: numbers, page formats, failures, hints. */

const NUMBER_LOCALES: Readonly<Record<Locale, string>> = { en: 'en-GB', fr: 'fr-FR' };

/** A number as the language writes it: `10.5` in English, `10,5` in French. */
export function formatNumber(locale: Locale, value: number, digits = 1): string {
  return new Intl.NumberFormat(NUMBER_LOCALES[locale], { maximumFractionDigits: digits }).format(
    value,
  );
}

/** Reads a number typed in either language (`10,5` or `10.5`); `undefined` when it is not one. */
export function parseNumber(text: string): number | undefined {
  const cleaned = text
    .trim()
    .replace(/[\s\u00a0\u202f]/g, '')
    .replace(',', '.');
  if (!/^-?\d*\.?\d+$/.test(cleaned) && !/^-?\d+\.$/.test(cleaned)) {
    return undefined;
  }
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : undefined;
}

const ZAP_FAMILY_NAMES: Readonly<Record<ZapFamily, string>> = {
  sans: 'Liberation Sans',
  serif: 'Liberation Serif',
  mono: 'Liberation Mono',
};

/** The name of the free font Zap writes a family with. */
export function zapFamilyName(family: ZapFamily): string {
  return ZAP_FAMILY_NAMES[family];
}

/** Paper sizes the page panel names, in millimetres (short side, long side). */
const PAPER_SIZES: readonly (readonly [string, number, number])[] = [
  ['A3', 297, 420],
  ['A4', 210, 297],
  ['A5', 148, 210],
  ['Letter', 216, 279],
  ['Legal', 216, 356],
];

/** "A4 portrait, 210 × 297 mm", or only the size for a paper without a name. */
export function pageDescription(t: EditorMessages, width: number, height: number): string {
  const toMm = (points: number): number => Math.round((points * 25.4) / 72);
  const [w, h] = [toMm(width), toMm(height)];
  const size = t.pageSize(w, h);
  const [short, long] = w < h ? [w, h] : [h, w];
  const paper = PAPER_SIZES.find(
    ([, side, other]) => Math.abs(short - side) <= 2 && Math.abs(long - other) <= 2,
  );
  return paper === undefined ? size : `${t.pageFormat(paper[0], w > h)}, ${size}`;
}

/** Items joined as a sentence: "a, b and c". */
export function listOf(t: EditorMessages, items: readonly string[]): string {
  if (items.length <= 1) {
    return items[0] ?? '';
  }
  return `${items.slice(0, -1).join(', ')} ${t.and} ${items[items.length - 1] ?? ''}`;
}

/** Why a PDF did not open (spec E1 to E4, E12). */
export function openFailureMessage(
  t: EditorMessages,
  failure: PdfEditFailure | undefined,
  fileName: string,
): string {
  switch (failure?.code) {
    case 'encrypted':
      return t.encrypted(fileName);
    case 'file-too-large':
    case 'total-too-large':
      return t.tooLarge;
    case 'too-many-pages':
      return t.tooManyPages;
    case 'unreadable':
      return t.unreadable;
    case 'too-complex':
      return t.tooComplex;
    case 'timeout':
      return t.tooHeavy;
    case 'worker-failed':
      return t.workerFailed;
    default:
      return t.notAPdf;
  }
}

/** Why a save failed (E6, E9, E11, E12); the document in the browser is untouched. */
export function saveFailureMessage(t: EditorMessages, failure: PdfEditFailure | undefined): string {
  switch (failure?.code) {
    case 'image-not-erasable':
      return t.imageNotErasable;
    case 'unsupported-character':
      return 'character' in failure && failure.character !== undefined
        ? t.noFontHas(`«\u00a0${failure.character}\u00a0»`)
        : t.saveFailed;
    case 'font-unavailable':
      return t.fontNotLoaded;
    case 'not-replaceable':
      return t.notReplaceableSave;
    case 'too-complex':
      return t.tooComplex;
    case 'timeout':
      return t.tooHeavy;
    case 'worker-failed':
      return t.workerFailed;
    // E9: a check that finds a removed text again gives the plain failure, nothing more.
    case 'verification-failed':
    default:
      return t.saveFailed;
  }
}

/** The line that says where a removed word is still in the saved file, if anywhere. */
export function remnantsMessage(
  t: EditorMessages,
  places: readonly RemnantPlace[],
): string | undefined {
  return places.length === 0
    ? undefined
    : t.remnants(
        listOf(
          t,
          places.map((place) => t.remnantPlaces[place]),
        ),
      );
}

/** The hint of the toolbar for the tool in use. */
export function toolHint(
  t: EditorMessages,
  tool: EditorToolName,
  annotate: AnnotateSettings,
  placing: boolean,
): string {
  if (placing) {
    return t.hintPlace;
  }
  switch (tool) {
    case 'select':
      return t.hintSelect;
    case 'replace':
      return t.hintReplace;
    case 'addText':
      return t.hintAddText;
    case 'image':
      return t.hintImage;
    case 'signature':
      return t.hintSignature;
    case 'whiteout':
      return t.hintWhiteout;
    case 'fill':
      return t.hintFill;
    case 'annotate':
      switch (annotate.tool) {
        case 'ink':
          return t.hintAnnotateDraw;
        case 'shape':
          return t.hintAnnotateShape;
        case 'note':
          return t.hintAnnotateNote;
        case 'underline':
          return t.hintAnnotateUnderline;
        case 'strike':
          return t.hintAnnotateStrike;
        case 'highlight':
          return t.hintAnnotateHighlight;
      }
  }
}

/** The name screen readers give an object placed on the page. */
export function objectLabel(t: EditorMessages, edit: Edit): string {
  const short = (text: string): string => {
    const line = text.split('\n')[0] ?? '';
    return line.length > 40 ? `${line.slice(0, 40)}…` : line;
  };
  switch (edit.kind) {
    case 'text':
      return t.objectText(short(edit.text));
    case 'replace':
      return t.objectReplaced(short(edit.text));
    case 'image':
      return edit.signature ? t.signature : t.image;
    case 'whiteout':
      return t.objectWhiteout;
    case 'annotation':
      return t.annotationLabel[edit.type];
  }
}
