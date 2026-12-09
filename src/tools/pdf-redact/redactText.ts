import type { RedactDocumentSummary } from '../../engines/pdf/redact/PdfRedactDocument';
import type { VerificationProblem } from '../../engines/pdf/redact/RedactionVerifier';
import type { RedactedFile, PdfRedactFailure } from '../../workers/pdfRedactProtocol';
import type { RedactDraft } from './redactState';
import { touchedOf } from './redactState';
import type { RedactMessages } from './messages';

/** Beyond this many untouched pages, a sentence says "the other pages" instead of listing them. */
const LISTED_PAGES = 6;

/**
 * Page numbers for a sentence: "1, 4 and 6", a run as "2 to 5". `pages` are indexes from 0 and
 * come out numbered from 1.
 */
export function pageList(pages: readonly number[], t: Pick<RedactMessages, 'and' | 'to'>): string {
  const sorted = [...new Set(pages)].sort((first, second) => first - second);
  const parts: string[] = [];
  let index = 0;
  while (index < sorted.length) {
    let end = index;
    while (sorted[end + 1] === (sorted[end] ?? 0) + 1) {
      end += 1;
    }
    const first = (sorted[index] ?? 0) + 1;
    const last = (sorted[end] ?? 0) + 1;
    if (end - index >= 2) {
      parts.push(`${String(first)}\u00a0${t.to}\u00a0${String(last)}`);
    } else {
      for (let page = index; page <= end; page += 1) {
        parts.push(String((sorted[page] ?? 0) + 1));
      }
    }
    index = end + 1;
  }
  const last = parts.pop();
  if (last === undefined) {
    return '';
  }
  return parts.length === 0 ? last : `${parts.join(', ')} ${t.and} ${last}`;
}

/** The pages of a document that a set of redacted pages leaves out. */
function othersOf(redone: readonly number[], pageCount: number): number[] {
  return Array.from({ length: pageCount }, (_, page) => page).filter(
    (page) => !redone.includes(page),
  );
}

/** What the confirmation says (spec § 2.1): what goes, what the pages lose, the original. */
export function confirmLines(
  t: RedactMessages,
  draft: RedactDraft,
  summary: RedactDocumentSummary,
): string[] {
  const redone = touchedOf(draft);
  const others = othersOf(redone, summary.pageCount);
  const lines = [t.confirmZones(draft.zones.length)];
  if (others.length === 0) {
    lines.push(t.confirmAll);
  } else {
    lines.push(
      t.confirmImages(
        pageList(redone, t),
        redone.length,
        others.length <= LISTED_PAGES
          ? t.othersUnchanged(pageList(others, t), others.length)
          : t.otherPagesUnchanged,
      ),
    );
  }
  lines.push(t.confirmOriginal);
  if (summary.annotations || summary.form) {
    lines.push(t.confirmRemoved);
  }
  if (summary.signed) {
    lines.push(t.confirmSigned);
  }
  return lines;
}

/** The lines of the check panel that say what was found and done (spec § 2, point 11). */
export interface ResultLines {
  /** Each is a check that passed. */
  readonly checks: readonly string[];
  /** Notes: pages in image, resolution, what stays on purpose. */
  readonly notes: readonly string[];
  /** Something to look at: a text left on pages that were not redacted. */
  readonly warnings: readonly string[];
}

export function resultLines(
  t: RedactMessages,
  draft: RedactDraft,
  file: Pick<RedactedFile, 'pages' | 'kept'>,
  pageCount: number,
): ResultLines {
  const redone = file.pages.map((page) => page.page);
  const others = othersOf(redone, pageCount);
  // What the user unticked stays readable, even on a page redrawn for another zone (A2).
  const onPurpose = new Map<string, Set<number>>();
  for (const query of draft.queries) {
    const pages = onPurpose.get(query.text) ?? new Set<number>();
    query.keptPages.forEach((page) => pages.add(page));
    onPurpose.set(query.text, pages);
  }
  for (const kept of file.kept) {
    if (kept.deliberate) {
      const pages = onPurpose.get(kept.text) ?? new Set<number>();
      kept.pages.forEach((page) => pages.add(page));
      onPurpose.set(kept.text, pages);
    }
  }
  const checks = draft.queries.map((query) => {
    const pages = [...(onPurpose.get(query.text) ?? [])].sort((a, b) => a - b);
    return pages.length === 0
      ? t.textGone(query.text)
      : t.textGoneExcept(query.text, t.pagesWord(pages.length, pageList(pages, t)));
  });
  checks.push(t.noTextUnder(draft.zones.length), t.partsGone);
  const notes = [
    t.pagesImages(
      pageList(redone, t),
      redone.length,
      others.length === 0
        ? undefined
        : others.length <= LISTED_PAGES
          ? t.othersKept(pageList(others, t), others.length)
          : t.otherPagesKept,
    ),
  ];
  for (const page of file.pages) {
    // The resolution of a page drawn under 200 dpi (E5).
    if (page.dpi < 199.5) {
      notes.push(t.lowResolution(page.page + 1, Math.round(page.dpi)));
    }
  }
  const warnings: string[] = [];
  for (const kept of file.kept) {
    const where = t.pagesWord(kept.pages.length, pageList(kept.pages, t));
    if (kept.deliberate) {
      if (!draft.queries.some((query) => query.text === kept.text)) {
        notes.push(t.keptOnPurpose(kept.text, where));
      }
    } else {
      warnings.push(t.keptElsewhere(kept.text, where));
    }
  }
  return { checks, notes, warnings };
}

/** Why a file did not open (E1 to E3): the same messages as the editor. */
export function openFailureMessage(
  t: RedactMessages,
  failure: PdfRedactFailure | undefined,
  fileName: string,
): string {
  switch (failure?.code) {
    case 'encrypted':
      return t.encrypted(fileName);
    case 'file-too-large':
    case 'total-too-large':
      return t.tooLarge;
    case 'too-many-pages':
      return t.pdfTooManyPages;
    case 'unreadable':
      return t.unreadable;
    case 'timeout':
      return t.tooHeavy;
    case 'worker-failed':
      return t.redactFailed;
    case 'no-document':
      return t.documentLost;
    default:
      return t.notAPdf;
  }
}

function problemLine(t: RedactMessages, problem: VerificationProblem): string {
  switch (problem.kind) {
    case 'several-revisions':
      return t.problemRevisions;
    case 'orphan-objects':
      return t.problemOrphans;
    case 'undecodable-stream':
      return t.problemUndecodable;
    case 'text-left':
      return t.stillThere(problem.text, problem.page === undefined ? undefined : problem.page + 1);
    case 'page-not-image':
      return t.problemNotImage(problem.page + 1);
    case 'zone-not-black':
      return t.problemNotBlack(problem.page + 1);
    case 'part-left':
      return problem.part === 'drawings' ? t.problemDrawings : t.problemPart;
  }
}

/** A failed redaction: the sentence, and what the check found (E5, E6). No file is offered. */
export interface RedactFailureText {
  readonly message: string;
  readonly details: readonly string[];
}

export function redactFailureText(
  t: RedactMessages,
  failure: PdfRedactFailure | undefined,
): RedactFailureText {
  switch (failure?.code) {
    case 'verification-failed': {
      const problems = 'problems' in failure ? failure.problems : [];
      return {
        message: t.checkFailed,
        details: problems.map((problem) => problemLine(t, problem)),
      };
    }
    case 'timeout':
    case 'too-complex':
      return { message: `${t.tooHeavy} ${t.noFileOffered}`, details: [] };
    case 'render-failed':
      return { message: t.renderFailed, details: [] };
    case 'no-document':
      return { message: t.documentLost, details: [] };
    default:
      return { message: t.redactFailed, details: [] };
  }
}

/** A size for a person: "412 KB", "1.3 MB". */
export function fileSize(bytes: number, locale: 'en' | 'fr'): string {
  const unit = locale === 'fr' ? ['o', 'Ko', 'Mo'] : ['B', 'KB', 'MB'];
  if (bytes < 1024) {
    return `${String(bytes)}\u00a0${unit[0] ?? ''}`;
  }
  if (bytes < 1024 * 1024) {
    return `${String(Math.round(bytes / 1024))}\u00a0${unit[1] ?? ''}`;
  }
  const megabytes = (bytes / (1024 * 1024)).toFixed(1);
  return `${locale === 'fr' ? megabytes.replace('.', ',') : megabytes}\u00a0${unit[2] ?? ''}`;
}
