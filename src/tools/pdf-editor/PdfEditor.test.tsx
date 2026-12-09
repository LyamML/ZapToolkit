import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { EditPlan, FontSelection } from '../../engines/pdf/edit/EditPlan';
import type { RemnantPlace } from '../../engines/pdf/edit/RemnantFinder';
import type {
  DocumentSummary,
  EditorWord,
  FontCheck,
  PageText,
  SearchMatch,
} from '../../engines/pdf/edit/PdfEditorDocument';
import { fileHandoff } from '../../app/handoff/FileHandoff';
import { navigate } from '../../app/router/router';
import { ToolShellContext, type ToolShell } from '../../app/shell/ToolShellContext';
import { saveFile } from '../../ui/saveFile';
import { PdfEditWorkerError } from '../../workers/PdfEditWorkerClient';
import { EDITOR_ALIASES } from './aliases';
import type { EditorGateway, SavedFile } from './EditorGateway';
import type { ViewTransform } from './geometry';
import { PdfEditor } from './PdfEditor';
import type { PdfView } from './pdfView';
import { SignatureStore } from './SignatureStore';

vi.mock('../../ui/saveFile', () => ({ saveFile: vi.fn() }));

const PAGE_HEIGHT = 842;
const TRANSFORM: ViewTransform = [1, 0, 0, -1, 0, PAGE_HEIGHT];

const WORD: EditorWord = {
  id: 'w1',
  glyphIds: ['g1', 'g2'],
  text: '1200',
  box: { x0: 50, y0: 700, x1: 80, y1: 712 },
  origin: { x: 50, y: 702 },
  angle: 0,
  size: 10,
  fontKey: 'F2',
  fill: [0, 0, 0],
  stream: 's1',
  block: 0,
  lineId: 'l1',
  replaceable: true,
};

const SUMMARY: DocumentSummary = {
  pageCount: 2,
  fonts: [
    {
      key: 'F2',
      name: 'SourceSans',
      subset: true,
      status: 'reusable',
      family: 'sans',
      bold: false,
      italic: false,
    },
  ],
  fields: [
    {
      name: 'Name',
      kind: 'text',
      value: '',
      options: [],
      multiline: false,
      readOnly: false,
      widgets: [{ page: 0, rect: { x0: 100, y0: 400, x1: 300, y1: 420 } }],
    },
  ],
  xfa: false,
  signed: false,
};

/** The next word of the line, and a word drawn in a Type 3 font (E6). */
const NEXT: EditorWord = {
  ...WORD,
  id: 'w2',
  glyphIds: ['g3'],
  text: 'euros',
  box: { x0: 84, y0: 700, x1: 110, y1: 712 },
  origin: { x: 84, y: 702 },
};
const LOCKED: EditorWord = {
  ...WORD,
  id: 'w3',
  glyphIds: ['g4'],
  text: 'Total',
  box: { x0: 50, y0: 600, x1: 80, y1: 612 },
  origin: { x: 50, y: 602 },
  lineId: 'l2',
  replaceable: false,
};

/** A word of the same line in another font, far to the right: another run of the line. */
const PAID: EditorWord = {
  ...WORD,
  id: 'w4',
  glyphIds: ['g5'],
  text: 'paid',
  box: { x0: 200, y0: 700, x1: 220, y1: 712 },
  origin: { x: 200, y: 702 },
  fontKey: 'F9',
};

class FakeGateway implements EditorGateway {
  readonly saved: EditPlan[] = [];
  pageText: PageText = {
    words: [WORD, NEXT, LOCKED, PAID],
    lines: [],
    pageBox: { x0: 0, y0: 0, x1: 595, y1: PAGE_HEIGHT },
    scanned: false,
  };
  failure: PdfEditWorkerError | undefined;
  saveFailure: PdfEditWorkerError | undefined;
  remnants: readonly RemnantPlace[] = [];
  summary: DocumentSummary = SUMMARY;

  open(): Promise<DocumentSummary> {
    return this.failure === undefined
      ? Promise.resolve(this.summary)
      : Promise.reject(this.failure);
  }

  words(): Promise<PageText> {
    return Promise.resolve(this.pageText);
  }

  /** Failures of the next font checks, in order. */
  checkFailures: PdfEditWorkerError[] = [];

  check(_font: FontSelection, text: string): Promise<FontCheck> {
    const failure = this.checkFailures.shift();
    if (failure !== undefined) {
      return Promise.reject(failure);
    }
    return Promise.resolve(
      text.includes('É')
        ? {
            kind: 'zap',
            family: 'sans',
            bold: false,
            italic: false,
            reason: 'missing-glyph',
            missing: ['É'],
          }
        : { kind: 'document' },
    );
  }

  search(): Promise<readonly SearchMatch[]> {
    return Promise.resolve([{ page: 0, wordIds: ['w1'], box: WORD.box }]);
  }

  save(plan: EditPlan): Promise<SavedFile> {
    if (this.saveFailure !== undefined) {
      return Promise.reject(this.saveFailure);
    }
    this.saved.push(plan);
    return Promise.resolve({ bytes: new Uint8Array([1, 2, 3]), remnants: this.remnants });
  }
}

const view: PdfView = {
  load: () =>
    Promise.resolve([
      { width: 595, height: PAGE_HEIGHT },
      { width: 595, height: PAGE_HEIGHT },
    ]),
  render: () => Promise.resolve(TRANSFORM),
  transform: () => Promise.resolve(TRANSFORM),
  close: () => undefined,
};

function aliasFor(slug: string) {
  const alias = EDITOR_ALIASES.find((candidate) => candidate.slug === slug);
  if (alias === undefined) {
    throw new Error(slug);
  }
  return alias;
}

function pdf(name = 'quote.pdf'): File {
  return new File(['%PDF-1.7'], name, { type: 'application/pdf' });
}

beforeAll(() => {
  Element.prototype.setPointerCapture = (): void => undefined;
  // jsdom draws nothing: the editor measures and samples without a canvas.
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
});

beforeEach(() => {
  vi.mocked(saveFile).mockClear();
  window.localStorage.clear();
});

function setup(slug = 'pdf-editor', prepare: (gateway: FakeGateway) => void = () => undefined) {
  const gateway = new FakeGateway();
  prepare(gateway);
  const requestRail = vi.fn();
  const fileOpened = vi.fn();
  const shell: ToolShell = { requestRail, fileOpened };
  render(
    <ToolShellContext value={shell}>
      <PdfEditor
        alias={aliasFor(slug)}
        gateway={gateway}
        view={view}
        signatures={new SignatureStore(window.localStorage)}
        toPng={() => Promise.reject(new Error('no canvas'))}
        loadExample={() => Promise.resolve(pdf('example.pdf'))}
        initialFiles={[]}
      />
    </ToolShellContext>,
  );
  return { gateway, shell: { requestRail, fileOpened }, user: userEvent.setup() };
}

async function open(user: ReturnType<typeof userEvent.setup>, ...files: File[]): Promise<void> {
  await user.upload(screen.getByLabelText('Choose a PDF'), files);
}

/** Presses the page at a point given in PDF units. */
function pressPage(x: number, y: number): void {
  const layer = screen.getByRole('img', { name: 'Page 1' });
  fireEvent.pointerDown(layer, { clientX: x, clientY: PAGE_HEIGHT - y, button: 0, pointerId: 1 });
  fireEvent.pointerUp(layer, { clientX: x, clientY: PAGE_HEIGHT - y, button: 0, pointerId: 1 });
}

/** The field laid over the page while a text is replaced. */
async function inlineField(): Promise<HTMLInputElement> {
  const [field] = await screen.findAllByRole('textbox', { name: 'New text' });
  if (!(field instanceof HTMLInputElement)) {
    throw new Error('No field');
  }
  return field;
}

describe('PdfEditor', () => {
  it('opens a PDF, lists its fonts and folds the sidebar', async () => {
    const { user, shell } = setup();
    await open(user, pdf());

    expect(await screen.findByText('Pages · 2')).toBeInTheDocument();
    expect(screen.getByText('SourceSans')).toBeInTheDocument();
    expect(screen.getByText('Partly embedded, reusable')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /File name/ })).toHaveValue('quote');
    expect(shell.requestRail).toHaveBeenLastCalledWith(true);
  });

  it('hands the document with its edits to Redact a PDF, in memory only (D-059)', async () => {
    const { user, gateway } = setup();
    await open(user, pdf('contract.pdf'));
    await screen.findByText('Pages · 2');
    fileHandoff.take();

    await user.click(screen.getAllByRole('button', { name: 'Redact ↗' })[0] as HTMLElement);

    await waitFor(() => {
      expect(window.location.pathname).toBe('/pdf/redact');
    });
    expect(gateway.saved).toHaveLength(1);
    expect(saveFile).not.toHaveBeenCalled();
    const [file, ...others] = fileHandoff.take();
    expect(others).toEqual([]);
    expect(file?.name).toBe('contract.pdf');
    expect(file?.type).toBe('application/pdf');
    expect(window.location.search).toBe('');
    expect(window.sessionStorage.length).toBe(0);
    navigate('/');
  });

  it('says why a protected PDF does not open', async () => {
    const { user, gateway } = setup();
    gateway.failure = new PdfEditWorkerError({ code: 'encrypted', fileName: 'quote.pdf' });
    await open(user, pdf());

    expect(await screen.findByRole('alert')).toHaveTextContent('“quote.pdf” is protected');
  });

  it('opens one PDF at a time', async () => {
    const { user } = setup();
    const input = screen.getByLabelText('Choose a PDF');
    input.setAttribute('multiple', '');
    await user.upload(input, [pdf('a.pdf'), pdf('b.pdf')]);

    expect(await screen.findByRole('alert')).toHaveTextContent('One PDF at a time');
  });

  it('opens the whole line of a word, the word selected, then saves the plan', async () => {
    const { user, gateway, shell } = setup('pdf-edit-text');
    await open(user, pdf());
    await screen.findByText('Pages · 2');
    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'Page 1' }).querySelector('g')).not.toBeNull();
    });

    act(() => {
      pressPage(60, 705);
    });
    const field = await inlineField();
    expect(field).toHaveValue('1200 euros');
    await waitFor(() => {
      expect(field).toHaveFocus();
    });
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 4]);
    expect(screen.getByText('SourceSans, from the document')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /Scope/ })).toBeNull();
    await user.keyboard('1250{Enter}');

    expect(await screen.findByText('Text replaced.', { selector: '.push' })).toBeVisible();
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Text replaced.');
    });
    // Back to the tool, ready for the next word.
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Replace text' })).toHaveFocus();
    });
    await user.click(screen.getAllByRole('button', { name: 'Save' })[0] as HTMLElement);

    await waitFor(() => {
      expect(saveFile).toHaveBeenCalledWith(expect.any(Uint8Array), 'quote.pdf', 'application/pdf');
    });
    expect(gateway.saved[0]?.edits).toEqual([
      expect.objectContaining({
        kind: 'replace',
        glyphIds: ['g1', 'g2', 'g3'],
        text: '1250 euros',
        origin: WORD.origin,
      }),
    ]);
    expect(gateway.saved[0]?.edits[0]).not.toHaveProperty('anchor');
    expect(shell.fileOpened).toHaveBeenCalledWith('quote.pdf');
  });

  it('opens a replaced line with its new text and changes it in place (D-062)', async () => {
    const { user, gateway } = setup('pdf-edit-text');
    await ready(user);
    act(() => {
      pressPage(60, 705);
    });
    await waitFor(async () => {
      expect(await inlineField()).toHaveFocus();
    });
    await user.keyboard('1250{Enter}');
    await screen.findByText('Text replaced.', { selector: '.push' });

    act(() => {
      pressPage(90, 705);
    });
    const field = await inlineField();
    expect(field).toHaveValue('1250 euros');
    await waitFor(() => {
      expect(field).toHaveFocus();
    });
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 10]);
    expect(screen.getByText('1200 euros', { selector: '.inp.ro' })).toBeInTheDocument();
    await user.keyboard('1300 euros{Enter}');
    await screen.findByText('Text replaced.', { selector: '.push' });

    await user.keyboard('{Control>}s{/Control}');
    await waitFor(() => {
      expect(gateway.saved).toHaveLength(1);
    });
    expect(gateway.saved[0]?.edits).toEqual([
      expect.objectContaining({ kind: 'replace', text: '1300 euros' }),
    ]);

    // Ctrl Z takes the change back, not the replacement.
    await user.keyboard('{Control>}z{/Control}{Control>}s{/Control}');
    await waitFor(() => {
      expect(gateway.saved).toHaveLength(2);
    });
    expect(gateway.saved[1]?.edits).toEqual([
      expect.objectContaining({ kind: 'replace', text: '1250 euros' }),
    ]);
  });

  it('says nothing when a font check gives way to the next key typed', async () => {
    const { user } = setup('pdf-edit-text', (fake) => {
      fake.checkFailures = [new PdfEditWorkerError({ code: 'superseded' })];
    });
    await ready(user);
    act(() => {
      pressPage(60, 705);
    });
    await waitFor(async () => {
      expect(await inlineField()).toHaveFocus();
    });
    await user.keyboard('1250');

    expect(await screen.findByRole('button', { name: 'Confirm' })).toBeEnabled();
    expect(screen.queryByText('The replacement font could not be loaded.')).toBeNull();
  });

  it('drops a replacement given its old text again', async () => {
    const { user, gateway } = setup('pdf-edit-text');
    await ready(user);
    act(() => {
      pressPage(60, 705);
    });
    await waitFor(async () => {
      expect(await inlineField()).toHaveFocus();
    });
    await user.keyboard('1250{Enter}');
    await screen.findByText('Text replaced.', { selector: '.push' });
    act(() => {
      pressPage(60, 705);
    });
    await waitFor(async () => {
      expect(await inlineField()).toHaveFocus();
    });
    await user.keyboard('1200 euros{Enter}');
    await screen.findByText('Text replaced.', { selector: '.push' });

    await user.keyboard('{Control>}s{/Control}');
    await waitFor(() => {
      expect(gateway.saved).toHaveLength(1);
    });
    expect(gateway.saved[0]?.edits).toEqual([]);
  });

  it('keeps a centred line centred (D-062)', async () => {
    const title: EditorWord = {
      ...WORD,
      id: 't1',
      glyphIds: ['t1'],
      text: 'Quote',
      box: { x0: 272.5, y0: 780, x1: 322.5, y1: 792 },
      origin: { x: 272.5, y: 782 },
      lineId: 'title',
    };
    const { user, gateway } = setup('pdf-edit-text', (fake) => {
      fake.pageText = {
        ...fake.pageText,
        words: [title, WORD, NEXT],
        lines: [
          { id: 'title', wordIds: ['t1'], text: 'Quote', box: title.box },
          { id: 'l1', wordIds: ['w1', 'w2'], text: '1200 euros', box: { ...WORD.box, x1: 110 } },
        ],
      };
    });
    await ready(user);
    act(() => {
      pressPage(290, 785);
    });
    await waitFor(async () => {
      expect(await inlineField()).toHaveFocus();
    });
    await user.keyboard('Quote 2026{Enter}');
    await screen.findByText('Text replaced.', { selector: '.push' });
    await user.keyboard('{Control>}s{/Control}');
    await waitFor(() => {
      expect(gateway.saved).toHaveLength(1);
    });
    expect(gateway.saved[0]?.edits).toEqual([
      expect.objectContaining({
        text: 'Quote 2026',
        anchor: { align: 'centre', width: 50 },
      }),
    ]);
  });

  it('writes in a Zap font when the document font lacks a character (A2)', async () => {
    const { user } = setup('pdf-edit-text');
    await open(user, pdf());
    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'Page 1' }).querySelector('g')).not.toBeNull();
    });
    act(() => {
      pressPage(60, 705);
    });
    const field = await screen.findAllByRole('textbox', { name: 'New text' });
    await user.clear(field[0] as HTMLElement);
    await user.type(field[0] as HTMLElement, 'École');

    expect(await screen.findByText(/is not in the font of the document/)).toHaveTextContent(
      '« É »',
    );
  });

  it('fills a form, flattens it and takes it back with Ctrl Z', async () => {
    const { user, gateway } = setup('pdf-flatten');
    await open(user, pdf());
    await screen.findByText('Pages · 2');

    expect(screen.getByRole('switch', { name: 'Flatten when saving' })).toBeChecked();
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Dubois');
    expect(screen.getByText('1 fields filled out of 1')).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Save' })[0] as HTMLElement);
    await waitFor(() => {
      expect(gateway.saved).toHaveLength(1);
    });
    expect(gateway.saved[0]).toMatchObject({ fields: { Name: 'Dubois' }, flatten: true });

    await user.click(screen.getByRole('button', { name: 'Undo (Ctrl Z)' }));
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Duboi');
  });

  it('finds a word and jumps to it', async () => {
    const { user } = setup();
    await open(user, pdf());
    await screen.findByText('Pages · 2');
    await user.keyboard('{Control>}f{/Control}');
    await user.type(await screen.findByLabelText('Find in the document'), '1200');

    expect(await screen.findByText('1 of 1')).toBeInTheDocument();
  });

  it('replaces a search result with its whole line, the result selected', async () => {
    const { user } = setup();
    await ready(user);
    await user.keyboard('{Control>}f{/Control}');
    await user.type(await screen.findByLabelText('Find in the document'), '1200');
    await screen.findByText('1 of 1');
    await user.click(screen.getByRole('button', { name: /^Replace$/ }));

    const field = await inlineField();
    expect(field).toHaveValue('1200 euros');
    await waitFor(() => {
      expect([field.selectionStart, field.selectionEnd]).toEqual([0, 4]);
    });
  });

  it('chooses a tool with its letter', async () => {
    const { user } = setup();
    await open(user, pdf());
    await screen.findByText('Pages · 2');
    await user.keyboard('w');

    expect(screen.getByRole('button', { name: 'Whiteout' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      screen.getByText('Draw a box over what must go', { selector: '.ed-hint' }),
    ).toBeVisible();
  });
});

/** Opens the example and waits for the words of the first page. */
async function ready(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await open(user, pdf());
  await screen.findByText('Pages · 2');
  await waitFor(() => {
    expect(screen.getByRole('img', { name: 'Page 1' }).querySelector('g')).not.toBeNull();
  });
}

function pageArea(): HTMLElement {
  return screen.getByRole('application', { name: 'Page 1' });
}

describe('PdfEditor, from the keyboard', () => {
  it('places a whiteout with Enter, moves it with the arrows and deletes it', async () => {
    const { user, gateway } = setup();
    await ready(user);
    await user.keyboard('w');
    act(() => {
      pageArea().focus();
    });
    await user.keyboard('{Enter}');

    const area = await screen.findByRole('button', { name: 'Whiteout area' });
    await waitFor(() => {
      expect(area).toHaveFocus();
    });
    await user.keyboard('{ArrowRight}{Shift>}{ArrowUp}{/Shift}');
    await user.keyboard('{Control>}s{/Control}');
    await waitFor(() => {
      expect(gateway.saved).toHaveLength(1);
    });
    // Centred on the A4 page (160 × 36 pt), then 1 pt right and 10 pt up.
    expect(gateway.saved[0]?.edits[0]).toMatchObject({
      kind: 'whiteout',
      rect: { x0: 218.5, y0: 413, x1: 378.5, y1: 449 },
    });

    act(() => {
      screen.getByRole('button', { name: 'Whiteout area' }).focus();
    });
    await user.keyboard('{Delete}');
    expect(screen.queryByRole('button', { name: 'Whiteout area' })).toBeNull();
    expect(pageArea()).toHaveFocus();
  });

  it('walks the words with the arrows and replaces one with Enter', async () => {
    const { user } = setup('pdf-edit-text');
    await ready(user);
    act(() => {
      pageArea().focus();
    });
    await user.keyboard('{ArrowRight}{ArrowRight}{Enter}');

    const field = await inlineField();
    expect(field).toHaveValue('1200 euros');
    await waitFor(() => {
      expect([field.selectionStart, field.selectionEnd]).toEqual([5, 10]);
    });
  });

  it('types a text from the keyboard, then resizes it with its handle', async () => {
    const { user, gateway } = setup();
    await ready(user);
    await user.keyboard('t');
    act(() => {
      pageArea().focus();
    });
    await user.keyboard('{Enter}');
    await user.type(await screen.findByRole('textbox', { name: 'Text' }), 'Bonjour');
    await user.keyboard('{Control>}{Enter}{/Control}');

    const object = await screen.findByRole('button', { name: 'Added text: “Bonjour”' });
    act(() => {
      object.focus();
    });
    act(() => {
      screen.getByRole('button', { name: 'Resize (arrows)' }).focus();
    });
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await user.keyboard('{Control>}s{/Control}');
    await waitFor(() => {
      expect(gateway.saved).toHaveLength(1);
    });
    const text = gateway.saved[0]?.edits[0];
    expect(text?.kind === 'text' ? text.style.size : 0).toBeGreaterThan(12);
  });

  it('goes back to Select with Escape once nothing is left to cancel', async () => {
    const { user } = setup();
    await ready(user);
    await user.keyboard('w');
    await user.keyboard('{Escape}');

    expect(screen.getByRole('button', { name: 'Select' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('leaves the shortcuts alone while a window is open', async () => {
    const { user } = setup();
    await ready(user);
    await user.keyboard('s');
    expect(await screen.findByRole('dialog', { name: 'Your signature' })).toBeInTheDocument();
    await user.keyboard('w');

    expect(screen.getByRole('button', { name: 'Signature' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('does not move the chosen object with the arrows of the toolbar', async () => {
    const { user, gateway } = setup();
    await ready(user);
    await user.keyboard('w');
    act(() => {
      pageArea().focus();
    });
    await user.keyboard('{Enter}');
    await screen.findByRole('button', { name: 'Whiteout area' });
    act(() => {
      screen.getByRole('button', { name: 'Whiteout' }).focus();
    });
    await user.keyboard('{ArrowRight}');
    await user.keyboard('{Control>}s{/Control}');
    await waitFor(() => {
      expect(gateway.saved).toHaveLength(1);
    });
    expect(gateway.saved[0]?.edits[0]).toMatchObject({ rect: { x0: 217.5 } });
  });

  it('focuses the search at once with Ctrl F, and gives it back to its button', async () => {
    const { user } = setup();
    await ready(user);
    act(() => {
      fireEvent.keyDown(document.body, { key: 'f', ctrlKey: true });
    });
    expect(screen.getByLabelText('Find in the document')).toHaveFocus();
    await user.keyboard('{Escape}');

    expect(screen.queryByLabelText('Find in the document')).toBeNull();
    expect(screen.getByRole('button', { name: 'Find in the document (Ctrl F)' })).toHaveFocus();
  });
});

describe('PdfEditor, messages', () => {
  it('says when the new text runs over the words beside it or off the page (A4)', async () => {
    const { user } = setup('pdf-edit-text');
    await ready(user);
    act(() => {
      pressPage(60, 705);
    });
    const field = await inlineField();
    await user.clear(field);
    await user.type(field, 'x'.repeat(30));
    expect(await screen.findByText('The text runs over the words beside it.')).toBeInTheDocument();
  });

  it('says when a line alone runs off the page (A4)', async () => {
    const { user } = setup('pdf-edit-text', (fake) => {
      fake.pageText = { ...fake.pageText, words: [WORD, NEXT] };
    });
    await ready(user);
    act(() => {
      pressPage(60, 705);
    });
    const field = await inlineField();
    await user.clear(field);
    await user.click(field);
    await user.paste('x'.repeat(110));
    expect(await screen.findByText('The text runs off the page.')).toBeInTheDocument();
  });

  it('offers whiteout for a text it cannot replace (E6)', async () => {
    const { user } = setup('pdf-edit-text');
    await ready(user);
    act(() => {
      pressPage(60, 605);
    });

    expect(
      await screen.findByText('This text cannot be replaced here.', {
        selector: '.info-line span',
      }),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Use whiteout' }));
    expect(screen.getByRole('button', { name: 'Whiteout' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('offers to add a text when there is nothing to fill in (A11)', async () => {
    const { user } = setup('pdf-fill-form', (gateway) => {
      gateway.summary = { ...SUMMARY, fields: [] };
    });
    await ready(user);

    expect(screen.getByText('This PDF has no fields to fill in.')).toBeVisible();
    await user.click(screen.getAllByRole('button', { name: 'Add text' }).at(-1) as HTMLElement);
    expect(screen.getByRole('button', { name: 'Add text', pressed: true })).toBeInTheDocument();
  });

  it('counts the changes again once the message has been seen', async () => {
    const { user } = setup('pdf-edit-text');
    await ready(user);
    act(() => {
      pressPage(60, 705);
    });
    const [field] = await screen.findAllByRole('textbox', { name: 'New text' });
    await user.clear(field as HTMLElement);
    await user.type(field as HTMLElement, '1250{Enter}');
    expect(await screen.findByText('Text replaced.', { selector: '.push' })).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Undo (Ctrl Z)' }));
    expect(screen.getByText('No changes', { selector: '.push' })).toBeVisible();
  });

  it('says where a removed word is still found after saving', async () => {
    const { user } = setup('pdf-editor', (gateway) => {
      gateway.remnants = ['bookmarks', 'metadata'];
    });
    await ready(user);
    await user.click(screen.getAllByRole('button', { name: 'Save' })[0] as HTMLElement);

    expect(
      await screen.findByText(
        'A removed word is still in the bookmarks and the metadata of the file.',
        { selector: '.push' },
      ),
    ).toHaveClass('is-warning');
  });

  it('says precisely why a save failed', async () => {
    const { user } = setup('pdf-editor', (gateway) => {
      gateway.saveFailure = new PdfEditWorkerError({
        code: 'not-replaceable',
        character: undefined,
      });
    });
    await ready(user);
    await user.click(screen.getAllByRole('button', { name: 'Save' })[0] as HTMLElement);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A replaced text is in a font Zap cannot write back.',
    );
    expect(saveFile).not.toHaveBeenCalled();
  });

  it('names the font that writes a missing character, and dots it on the page', async () => {
    const { user } = setup('pdf-edit-text');
    await ready(user);
    act(() => {
      pressPage(60, 705);
    });
    const [field] = await screen.findAllByRole('textbox', { name: 'New text' });
    await user.clear(field as HTMLElement);
    await user.type(field as HTMLElement, 'École');

    await screen.findByText(/written in Liberation Sans/);
    expect(document.querySelector('.ed-font-note')?.textContent).toBe('replaces «\u00a0É\u00a0»');
    expect(screen.getByText(/written in Liberation Sans/)).toBeInTheDocument();
    expect(document.querySelector('.ed-fallback')).toHaveTextContent('É');
  });

  it('describes the page in the Document panel', async () => {
    const { user } = setup();
    await ready(user);
    expect(screen.getByText('A4 portrait, 210 × 297 mm')).toBeInTheDocument();
  });
});

describe('PdfEditor, leaving', () => {
  it('asks before leaving with unsaved changes, and stays when told to', async () => {
    const { user } = setup();
    await ready(user);
    await user.keyboard('w');
    act(() => {
      pageArea().focus();
    });
    await user.keyboard('{Enter}');
    await screen.findByRole('button', { name: 'Whiteout area' });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const before = window.location.pathname;

    act(() => {
      navigate('/elsewhere');
    });
    expect(confirm).toHaveBeenCalledWith('Your changes are not saved.');
    expect(window.location.pathname).toBe(before);

    // Once saved, nothing is lost: no question.
    confirm.mockClear();
    await user.click(screen.getAllByRole('button', { name: 'Save' })[0] as HTMLElement);
    await screen.findByText('Saved.', { selector: '.push' });
    act(() => {
      navigate(before);
    });
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
  });
});
