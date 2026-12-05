// @vitest-environment node
import { PDFDocument } from '@cantoo/pdf-lib';
import { unzipSync } from 'fflate';

import { ZipBundle } from '../../engines/archive/ZipBundle';
import { InvalidRangeError } from '../../engines/pdf/PageRangeParser';
import { PdfLibReader } from '../../engines/pdf/PdfLibReader';
import { PdfLibWriter } from '../../engines/pdf/PdfLibWriter';
import { PdfLimits } from '../../engines/pdf/PdfLimits';
import { makePdf } from '../../engines/pdf/testing';
import { PdfWorkerClient, type WorkerPort } from '../../workers/PdfWorkerClient';
import { PdfWorkerHost } from '../../workers/PdfWorkerHost';
import type { PdfRequest, PdfResponse } from '../../workers/pdfProtocol';
import { PdfOrganizerSession, type SplitWords } from './PdfOrganizerSession';

const ENGLISH_WORDS: SplitWords = { part: 'part', archive: 'split' };
const FRENCH_WORDS: SplitWords = { part: 'partie', archive: 'decoupe' };

class InProcessPort implements WorkerPort {
  private listener: ((event: MessageEvent<PdfResponse>) => void) | undefined;
  private readonly host = new PdfWorkerHost(
    new PdfLibReader(),
    new PdfLibWriter(),
    new ZipBundle(),
  );
  readonly sent: PdfRequest[] = [];

  postMessage(request: PdfRequest): void {
    this.sent.push(request);
    void this.host.handle(request).then(({ response }) => {
      this.listener?.({ data: response } as MessageEvent<PdfResponse>);
    });
  }

  addEventListener(_type: 'message', listener: (event: MessageEvent<PdfResponse>) => void): void {
    this.listener = listener;
  }

  terminate(): void {
    this.listener = undefined;
  }
}

async function pdfFile(name: string, pageCount: number, firstWidth = 100): Promise<File> {
  return new File([await makePdf(pageCount, { firstWidth })], name, { type: 'application/pdf' });
}

function newSession(limits = PdfLimits.standard()): {
  session: PdfOrganizerSession;
  port: InProcessPort;
} {
  const port = new InProcessPort();
  return { session: new PdfOrganizerSession(new PdfWorkerClient(() => port), limits), port };
}

async function widths(bytes: Uint8Array): Promise<number[]> {
  const document = await PDFDocument.load(bytes);
  return document.getPages().map((page) => page.getWidth());
}

describe('PdfOrganizerSession', () => {
  describe('adding files (nominal, A4)', () => {
    it('adds the pages of each file, in the order they were dropped', async () => {
      const { session } = newSession();

      const rejected = await session.addFiles([
        await pdfFile('a.pdf', 2),
        await pdfFile('b.pdf', 1),
      ]);

      const state = session.getState();
      expect(rejected).toEqual([]);
      expect(state.sources.map((source) => [source.name, source.pageCount])).toEqual([
        ['a.pdf', 2],
        ['b.pdf', 1],
      ]);
      expect(state.sequence.length).toBe(3);
      expect(state.busy).toBe(false);
    });

    it('tells listeners when the state changes', async () => {
      const { session } = newSession();
      const listener = vi.fn();
      const unsubscribe = session.subscribe(listener);

      await session.addFiles([await pdfFile('a.pdf', 1)]);
      unsubscribe();
      session.selectAll();

      expect(listener).toHaveBeenCalled();
      const calls = listener.mock.calls.length;
      session.clearSelection();
      expect(listener.mock.calls.length).toBe(calls);
    });
  });

  describe('refused files (E1 to E5)', () => {
    it('refuses a file that is not a PDF and keeps the others', async () => {
      const { session } = newSession();

      const rejected = await session.addFiles([
        new File(['not a pdf'], 'photo.pdf'),
        await pdfFile('a.pdf', 1),
      ]);

      expect(rejected.map((r) => [r.fileName, r.error.code])).toEqual([['photo.pdf', 'not-a-pdf']]);
      expect(session.getState().sources).toHaveLength(1);
    });

    it('refuses the file that goes over the number of files, before reading it', async () => {
      const { session, port } = newSession(
        new PdfLimits({
          maxFileBytes: 10_000_000,
          maxTotalBytes: 10_000_000,
          maxFiles: 1,
          maxTotalPages: 99,
        }),
      );

      const rejected = await session.addFiles([
        await pdfFile('a.pdf', 1),
        await pdfFile('b.pdf', 1),
      ]);

      expect(rejected.map((r) => r.error.code)).toEqual(['too-many-files']);
      expect(port.sent.filter((request) => request.type === 'open')).toHaveLength(1);
    });

    it('refuses a file too large without sending it to the worker', async () => {
      const { session, port } = newSession(
        new PdfLimits({ maxFileBytes: 10, maxTotalBytes: 100, maxFiles: 5, maxTotalPages: 99 }),
      );

      const rejected = await session.addFiles([await pdfFile('big.pdf', 1)]);

      expect(rejected.map((r) => r.error.code)).toEqual(['file-too-large']);
      expect(port.sent).toEqual([]);
    });

    it('refuses a file that goes over the page limit and lets the worker forget it', async () => {
      const { session, port } = newSession(
        new PdfLimits({
          maxFileBytes: 10_000_000,
          maxTotalBytes: 10_000_000,
          maxFiles: 5,
          maxTotalPages: 3,
        }),
      );

      const rejected = await session.addFiles([
        await pdfFile('a.pdf', 2),
        await pdfFile('b.pdf', 2),
      ]);

      expect(rejected.map((r) => r.error.code)).toEqual(['too-many-pages']);
      expect(session.getState().sequence.length).toBe(2);
      expect(port.sent.at(-1)?.type).toBe('forget');
    });
  });

  describe('organising pages', () => {
    async function threePages(): Promise<PdfOrganizerSession> {
      const { session } = newSession();
      await session.addFiles([await pdfFile('a.pdf', 3)]);
      return session;
    }

    it('selects pages by clicking and by typing ranges (A3)', async () => {
      const session = await threePages();

      session.toggle(0);
      session.selectSpan(1, 2);
      expect(session.getState().selection.positions).toEqual([0, 1, 2]);

      session.selectPages('2');
      expect(session.getState().selection.positions).toEqual([1]);
    });

    it('refuses an invalid range and keeps the selection (E7)', async () => {
      const session = await threePages();
      session.selectAll();

      expect(() => {
        session.selectPages('7');
      }).toThrow(InvalidRangeError);
      expect(session.getState().selection.size).toBe(3);
    });

    it('keeps the selection on the same pages when they move', async () => {
      const session = await threePages();
      session.toggle(0);

      session.shiftSelected(1);

      expect(session.getState().selection.positions).toEqual([1]);
      expect(session.getState().sequence.at(1)?.pageIndex).toBe(0);
    });

    it('rotates, removes and keeps the selected pages', async () => {
      const session = await threePages();
      session.toggle(2);
      session.rotateSelected(1);
      expect(session.getState().sequence.at(2)?.rotation.degrees).toBe(90);

      session.removeSelected();
      expect(session.getState().sequence.length).toBe(2);
      expect(session.getState().selection.isEmpty).toBe(true);

      session.toggle(1);
      session.keepSelected();
      expect(session.getState().sequence.pages.map((page) => page.pageIndex)).toEqual([1]);
    });

    it('reverses, and moves a page by drag and drop', async () => {
      const session = await threePages();

      session.reverse();
      expect(session.getState().sequence.pages.map((page) => page.pageIndex)).toEqual([2, 1, 0]);
      session.movePage(0, 2);
      expect(session.getState().sequence.pages.map((page) => page.pageIndex)).toEqual([1, 0, 2]);
    });

    it('undoes and redoes changes (A5)', async () => {
      const session = await threePages();
      session.reverse();

      session.undo();
      expect(session.getState().sequence.at(0)?.pageIndex).toBe(0);
      expect(session.getState().canRedo).toBe(true);

      session.redo();
      expect(session.getState().sequence.at(0)?.pageIndex).toBe(2);
    });
  });

  describe('one page at a time (toolbar on a page)', () => {
    async function threePages(): Promise<PdfOrganizerSession> {
      const { session } = newSession();
      await session.addFiles([await pdfFile('a.pdf', 3)]);
      return session;
    }

    function indexes(session: PdfOrganizerSession): number[] {
      return session.getState().sequence.pages.map((page) => page.pageIndex);
    }

    it('rotates, duplicates or removes a single page, selected or not', async () => {
      const session = await threePages();
      session.toggle(0);

      session.rotatePage(1, 1);
      expect(session.getState().sequence.at(1)?.rotation.degrees).toBe(90);
      session.duplicatePage(1);
      expect(indexes(session)).toEqual([0, 1, 1, 2]);
      expect(session.getState().sequence.at(2)?.rotation.degrees).toBe(90);
      session.removePage(3);
      expect(indexes(session)).toEqual([0, 1, 1]);
      expect(session.getState().selection.positions).toEqual([0]);
    });

    it('duplicates the selected pages (A8)', async () => {
      const session = await threePages();
      session.toggle(0);
      session.toggle(2);

      session.duplicateSelected();

      expect(indexes(session)).toEqual([0, 0, 1, 2, 2]);
      expect(session.getState().selection.positions).toEqual([0, 3]);
    });
  });

  describe('adding pages of a loaded file (A7)', () => {
    async function oneFile(): Promise<{ session: PdfOrganizerSession; id: string }> {
      const { session } = newSession();
      await session.addFiles([await pdfFile('a.pdf', 4)]);
      session.selectPages('2-4');
      session.removeSelected();
      const id = session.getState().sources[0]?.id ?? '';
      return { session, id };
    }

    function indexes(session: PdfOrganizerSession): number[] {
      return session.getState().sequence.pages.map((page) => page.pageIndex);
    }

    it('adds every page of a file again, at the end', async () => {
      const { session, id } = await oneFile();

      session.addSourcePages(id);

      expect(indexes(session)).toEqual([0, 0, 1, 2, 3]);
    });

    it('inserts one page of a file where it is dropped', async () => {
      const { session, id } = await oneFile();

      session.insertSourcePage(id, 3, 0);

      expect(indexes(session)).toEqual([3, 0]);
      session.undo();
      expect(indexes(session)).toEqual([0]);
    });

    it('adds one page of a file at the end, when it is clicked', async () => {
      const { session, id } = await oneFile();

      session.addSourcePage(id, 2);
      session.addSourcePage(id, 0);

      expect(indexes(session)).toEqual([0, 2, 0]);
      session.undo();
      expect(indexes(session)).toEqual([0, 2]);
    });

    it('ignores a file that is no longer loaded', async () => {
      const { session } = await oneFile();

      session.addSourcePages('gone');
      session.addSourcePage('gone', 0);
      session.insertSourcePage('gone', 0, 0);

      expect(indexes(session)).toEqual([0]);
    });
  });

  describe('the new PDF: name and size', () => {
    it('estimates the size from the share of each file it uses', async () => {
      const { session } = newSession();
      const a = await pdfFile('a.pdf', 4);
      await session.addFiles([a]);
      session.selectPages('1-2');
      session.removeSelected();

      expect(session.getState().estimatedBytes).toBe(a.size / 2);
    });

    it('takes the name typed by the user, cleaned and with its extension (A9)', async () => {
      const { session } = newSession();
      await session.addFiles([await pdfFile('devis.pdf', 2)]);
      expect(session.outputName('organise')).toBe('devis-organise.pdf');

      session.rename('  Contrat: complet.pdf ');

      expect(session.getState().customName).toBe('Contrat- complet');
      expect(session.outputName('organise')).toBe('Contrat- complet.pdf');
      expect((await session.exportPdf('organise')).name).toBe('Contrat- complet.pdf');
      expect(session.archiveName(FRENCH_WORDS)).toBe('Contrat- complet.zip');
      const split = await session.split({ kind: 'each' }, FRENCH_WORDS);
      expect(split.name).toBe('Contrat- complet.zip');
      expect(session.planSplit({ kind: 'each' }, FRENCH_WORDS)[0]?.name).toBe(
        'Contrat- complet-partie-01.pdf',
      );
    });

    it('goes back to the automatic name when the name is cleared', async () => {
      const { session } = newSession();
      await session.addFiles([await pdfFile('devis.pdf', 1)]);
      session.rename('autre');

      session.rename('   ');

      expect(session.getState().customName).toBeUndefined();
      expect(session.outputName('extrait')).toBe('devis-extrait.pdf');
    });
  });

  describe('files (A1 merge)', () => {
    it('removes a file and its pages, and lets the worker forget it', async () => {
      const { session, port } = newSession();
      await session.addFiles([await pdfFile('a.pdf', 1), await pdfFile('b.pdf', 2)]);
      const first = session.getState().sources[0];

      session.removeSource(first?.id ?? '');

      expect(session.getState().sources.map((source) => source.name)).toEqual(['b.pdf']);
      expect(session.getState().sequence.length).toBe(2);
      expect(session.getState().canUndo).toBe(false);
      expect(port.sent.at(-1)).toMatchObject({ type: 'forget', sourceId: first?.id });
    });

    it('empties the new PDF but keeps the files, and can be undone (A6)', async () => {
      const { session, port } = newSession();
      await session.addFiles([await pdfFile('a.pdf', 2), await pdfFile('b.pdf', 1)]);
      session.selectAll();
      const sent = port.sent.length;

      session.clearPages();

      expect(session.getState().sources.map((source) => source.name)).toEqual(['a.pdf', 'b.pdf']);
      expect(session.getState().sequence.isEmpty).toBe(true);
      expect(session.getState().selection.isEmpty).toBe(true);
      expect(port.sent.length).toBe(sent);
      session.undo();
      expect(session.getState().sequence.length).toBe(3);
    });
  });

  describe('downloading', () => {
    it('builds the PDF, named after the first file (nominal)', async () => {
      const { session } = newSession();
      await session.addFiles([await pdfFile('devis.pdf', 2, 100), await pdfFile('b.pdf', 1, 300)]);
      session.reverse();

      const output = await session.exportPdf('fusionne');

      expect(output.name).toBe('b-fusionne.pdf');
      expect(output.type).toBe('application/pdf');
      expect(await widths(output.bytes)).toEqual([300, 101, 100]);
    });

    it('refuses to build an empty document (E8)', async () => {
      const { session } = newSession();

      await expect(session.exportPdf('organise')).rejects.toMatchObject({ code: 'empty-sequence' });
      expect(session.getState().busy).toBe(false);
    });

    it('splits by ranges into a ZIP (A2)', async () => {
      const { session } = newSession();
      await session.addFiles([await pdfFile('devis.pdf', 5)]);

      const output = await session.split({ kind: 'ranges', input: '1-2, 5' }, FRENCH_WORDS);

      expect(output.name).toBe('devis-decoupe.zip');
      expect(output.type).toBe('application/zip');
      expect(Object.keys(unzipSync(output.bytes))).toEqual(['devis-p1-2.pdf', 'devis-p5.pdf']);
    });

    it('splits every N pages and page by page, naming the parts in the language given', async () => {
      const { session } = newSession();
      await session.addFiles([await pdfFile('devis.pdf', 3)]);

      const every = await session.split({ kind: 'every', size: 2 }, ENGLISH_WORDS);
      const each = await session.split({ kind: 'each' }, FRENCH_WORDS);

      expect(Object.keys(unzipSync(every.bytes))).toEqual([
        'devis-part-01.pdf',
        'devis-part-02.pdf',
      ]);
      expect(Object.keys(unzipSync(each.bytes))).toHaveLength(3);
    });

    it('gives a plain PDF when the split has a single part', async () => {
      const { session } = newSession();
      await session.addFiles([await pdfFile('devis.pdf', 3)]);

      const output = await session.split({ kind: 'ranges', input: '2-3' }, FRENCH_WORDS);

      expect(output.name).toBe('devis-p2-3.pdf');
      expect(await widths(output.bytes)).toEqual([101, 102]);
    });
  });

  describe('version 2 (D-045)', () => {
    async function twoFiles(): Promise<PdfOrganizerSession> {
      const { session } = newSession();
      await session.addFiles([await pdfFile('devis.pdf', 3, 100), await pdfFile('b.pdf', 1, 300)]);
      return session;
    }

    function describeSequence(session: PdfOrganizerSession): string {
      const ids = session.getState().sources.map((source) => source.id);
      return session
        .getState()
        .sequence.pages.map((page) =>
          page.isBlank
            ? '_'
            : `${'ab'[ids.indexOf(page.sourceId)] ?? '?'}${String(page.pageIndex + 1)}`,
        )
        .join(' ');
    }

    it('moves the selected pages to the start or the end; the selection follows (A11)', async () => {
      const session = await twoFiles();
      session.selectPages('2, 4');

      session.moveSelectedToStart();
      expect(describeSequence(session)).toBe('a2 b1 a1 a3');
      expect(session.getState().selection.positions).toEqual([0, 1]);

      session.moveSelectedToEnd();
      expect(describeSequence(session)).toBe('a1 a3 a2 b1');
      expect(session.getState().selection.positions).toEqual([2, 3]);

      session.undo();
      expect(describeSequence(session)).toBe('a2 b1 a1 a3');
    });

    it('moves one page to the start or the end, whatever is selected (A10)', async () => {
      const session = await twoFiles();
      session.toggle(0);

      session.movePageToEnd(1);
      expect(describeSequence(session)).toBe('a1 a3 b1 a2');
      session.movePageToStart(2);
      expect(describeSequence(session)).toBe('b1 a1 a3 a2');
      expect(session.getState().selection.positions).toEqual([1]);
    });

    it('inserts a blank page after a page, or at the end, and undoes it (A12)', async () => {
      const session = await twoFiles();

      session.insertBlankAfter(0);
      session.addBlank();
      expect(describeSequence(session)).toBe('a1 _ a2 a3 b1 _');

      session.undo();
      expect(describeSequence(session)).toBe('a1 _ a2 a3 b1');
    });

    it('saves a blank page with the size of the page before it (A12)', async () => {
      const session = await twoFiles();
      session.insertBlankAfter(3);
      session.insertBlankAfter(0);

      const output = await session.exportPdf('organise');

      expect(await widths(output.bytes)).toEqual([100, 100, 101, 102, 300, 300]);
    });

    it('names the new PDF after the first file, even behind a blank page', async () => {
      const session = await twoFiles();
      session.movePageToStart(3);
      session.insertBlankAfter(0);
      session.movePageToStart(1);

      expect(session.outputName('organise')).toBe('b-organise.pdf');
    });

    it('plans a split with the names and positions of its parts, for the preview (A15)', async () => {
      const session = await twoFiles();

      const parts = session.planSplit({ kind: 'every', size: 3 }, FRENCH_WORDS);

      expect(parts.map((part) => part.name)).toEqual([
        'devis-partie-01.pdf',
        'devis-partie-02.pdf',
      ]);
      expect(parts.map((part) => part.selection.positions)).toEqual([[0, 1, 2], [3]]);
      expect(parts.map((part) => part.label)).toEqual(['1-3', '4']);
      expect(session.archiveName(ENGLISH_WORDS)).toBe('devis-split.zip');
    });

    it('refuses to plan a split with a wrong range (E7)', async () => {
      const session = await twoFiles();

      expect(() => session.planSplit({ kind: 'ranges', input: '9' }, FRENCH_WORDS)).toThrow(
        InvalidRangeError,
      );
    });

    it('selects the odd or the even pages, without removing any (A14)', async () => {
      const session = await twoFiles();

      session.selectOdd();
      expect(session.getState().selection.positions).toEqual([0, 2]);
      session.selectEven();
      expect(session.getState().selection.positions).toEqual([1, 3]);
      expect(session.getState().sequence.length).toBe(4);
    });

    it('puts a blank page after the last selected page, or at the end (A12)', async () => {
      const session = await twoFiles();

      session.addBlank();
      expect(describeSequence(session)).toBe('a1 a2 a3 b1 _');
      session.selectPages('1-2');
      session.addBlank();
      expect(describeSequence(session)).toBe('a1 a2 _ a3 b1 _');
      expect(session.getState().selection.positions).toEqual([0, 1]);
    });

    it('drops the blank pages with the last file', async () => {
      const session = await twoFiles();
      session.insertBlankAfter(0);
      const ids = session.getState().sources.map((source) => source.id);

      session.removeSource(ids[0] ?? '');
      // The blank page stays while a file is left.
      expect(session.getState().sequence.pages.map((page) => page.isBlank)).toEqual([true, false]);
      session.removeSource(ids[1] ?? '');

      expect(session.getState().sequence.isEmpty).toBe(true);
    });

    it('refuses a change that would make the new PDF longer than the limit (D-029)', async () => {
      const limits = new PdfLimits({
        maxFileBytes: 10 * 1024 * 1024,
        maxTotalBytes: 20 * 1024 * 1024,
        maxFiles: 5,
        maxTotalPages: 5,
      });
      const { session } = newSession(limits);
      await session.addFiles([await pdfFile('a.pdf', 4)]);

      session.addBlank();
      expect(session.getState().refusal).toBeUndefined();
      session.selectAll();
      session.duplicateSelected();

      expect(session.getState().sequence.length).toBe(5);
      expect(session.getState().refusal?.code).toBe('too-many-pages');
      session.reverse();
      expect(session.getState().refusal).toBeUndefined();
    });
  });
});
