import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { EditPlan, FontSelection } from '../../engines/pdf/edit/EditPlan';
import type {
  DocumentSummary,
  EditorWord,
  FontCheck,
  PageText,
  SearchMatch,
} from '../../engines/pdf/edit/PdfEditorDocument';
import { ToolShellContext, type ToolShell } from '../../app/shell/ToolShellContext';
import { saveFile } from '../../ui/saveFile';
import { PdfEditWorkerError } from '../../workers/PdfEditWorkerClient';
import { EDITOR_ALIASES } from './aliases';
import type { EditorGateway } from './EditorGateway';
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

class FakeGateway implements EditorGateway {
  readonly saved: EditPlan[] = [];
  failure: PdfEditWorkerError | undefined;

  open(): Promise<DocumentSummary> {
    return this.failure === undefined ? Promise.resolve(SUMMARY) : Promise.reject(this.failure);
  }

  words(): Promise<PageText> {
    return Promise.resolve({ words: [WORD], lines: [], scanned: false });
  }

  check(_font: FontSelection, text: string): Promise<FontCheck> {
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

  save(plan: EditPlan): Promise<Uint8Array> {
    this.saved.push(plan);
    return Promise.resolve(new Uint8Array([1, 2, 3]));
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
});

beforeEach(() => {
  vi.mocked(saveFile).mockClear();
  window.localStorage.clear();
});

function setup(slug = 'pdf-editor') {
  const gateway = new FakeGateway();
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

  it('replaces a word, then saves the plan as a new file', async () => {
    const { user, gateway, shell } = setup('pdf-edit-text');
    await open(user, pdf());
    await screen.findByText('Pages · 2');
    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'Page 1' }).querySelector('g')).not.toBeNull();
    });

    act(() => {
      pressPage(60, 705);
    });
    const [field] = await screen.findAllByRole('textbox', { name: 'New text' });
    if (field === undefined) {
      throw new Error('No field');
    }
    expect(screen.getByText('SourceSans, from the document')).toBeInTheDocument();
    await user.clear(field);
    await user.type(field, '1250{Enter}');

    expect(await screen.findByText('Text replaced.')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Save' })[0] as HTMLElement);

    await waitFor(() => {
      expect(saveFile).toHaveBeenCalledWith(expect.any(Uint8Array), 'quote.pdf', 'application/pdf');
    });
    expect(gateway.saved[0]?.edits).toEqual([
      expect.objectContaining({ kind: 'replace', glyphIds: ['g1', 'g2'], text: '1250' }),
    ]);
    expect(shell.fileOpened).toHaveBeenCalledWith('quote.pdf');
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
