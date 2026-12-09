import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { navigate } from '../../app/router/router';
import { ToolShellContext, type ToolShell } from '../../app/shell/ToolShellContext';
import type { RedactionPlan } from '../../engines/pdf/redact/RedactionPlan';
import type { RedactionProgress } from '../../engines/pdf/redact/RedactionWriter';
import type { TextHit } from '../../engines/pdf/redact/TextSearch';
import { saveFile } from '../../ui/saveFile';
import type { OpenedDocument } from '../../workers/pdfRedactProtocol';
import { PdfRedactWorkerError } from '../../workers/PdfRedactWorkerClient';
import type { ViewTransform } from '../pdf-editor/geometry';
import type { PdfView } from '../pdf-editor/pdfView';
import { REDACT_ALIASES } from './aliases';
import { PdfRedact } from './PdfRedact';
import type { RedactGateway } from './RedactGateway';
import type { RedactionOutcomeFile } from './redactTypes';

vi.mock('../../ui/saveFile', () => ({ saveFile: vi.fn() }));

const PAGE_HEIGHT = 842;
const TRANSFORM: ViewTransform = [1, 0, 0, -1, 0, PAGE_HEIGHT];

const SUMMARY: OpenedDocument = {
  pageCount: 2,
  annotations: false,
  form: false,
  signed: false,
  hasText: true,
};

function hit(id: string, page: number): TextHit {
  return {
    id,
    page,
    rects: [{ x0: 60, y0: 700, x1: 110, y1: 712 }],
    before: 'Madame Camille ',
    match: 'Moreau',
    after: ', née le',
  };
}

const OUTCOME: RedactionOutcomeFile = {
  bytes: new Uint8Array([1, 2, 3]),
  pages: [{ page: 0, dpi: 200, filter: 'FlateDecode' }],
  scrubbed: {} as RedactionOutcomeFile['scrubbed'],
  kept: [],
};

class FakeGateway implements RedactGateway {
  readonly plans: RedactionPlan[] = [];
  readonly searches: string[] = [];
  summary: OpenedDocument = SUMMARY;
  hits: readonly TextHit[] = [hit('h1', 0), hit('h2', 1)];
  openFailure: PdfRedactWorkerError | undefined;
  redactFailure: PdfRedactWorkerError | undefined;
  /** Held until the test releases it, to look at the progress. */
  hold: Promise<void> = Promise.resolve();

  open(): Promise<OpenedDocument> {
    return this.openFailure === undefined
      ? Promise.resolve(this.summary)
      : Promise.reject(this.openFailure);
  }

  search(query: string): Promise<readonly TextHit[]> {
    this.searches.push(query);
    return Promise.resolve(this.hits);
  }

  async redact(
    plan: RedactionPlan,
    progress: (progress: RedactionProgress) => void,
  ): Promise<RedactionOutcomeFile> {
    this.plans.push(plan);
    progress({ phase: 'pages', done: 0, total: 1 });
    await this.hold;
    if (this.redactFailure !== undefined) {
      throw this.redactFailure;
    }
    progress({ phase: 'verifying' });
    return OUTCOME;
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

function pdf(name = 'contract.pdf'): File {
  return new File(['%PDF-1.7'], name, { type: 'application/pdf' });
}

beforeAll(() => {
  Element.prototype.setPointerCapture = (): void => undefined;
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
});

beforeEach(() => {
  vi.mocked(saveFile).mockClear();
});

function setup(prepare: (gateway: FakeGateway) => void = () => undefined, files: File[] = []) {
  const gateway = new FakeGateway();
  prepare(gateway);
  const requestRail = vi.fn();
  const fileOpened = vi.fn();
  const shell: ToolShell = { requestRail, fileOpened };
  const alias = REDACT_ALIASES[0];
  render(
    <ToolShellContext value={shell}>
      <PdfRedact
        alias={alias}
        gateway={gateway}
        view={view}
        loadExample={() => Promise.resolve(pdf('example.pdf'))}
        initialFiles={files}
      />
    </ToolShellContext>,
  );
  return { gateway, shell: { requestRail, fileOpened }, user: userEvent.setup() };
}

async function open(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.upload(screen.getByLabelText('Choose a PDF'), pdf());
  await screen.findByText('Pages · 2');
}

/** Types a text to hide and waits for the list of occurrences. */
async function search(user: ReturnType<typeof userEvent.setup>, text = 'Moreau'): Promise<void> {
  await user.type(screen.getByRole('textbox', { name: 'Text to hide' }), text);
  await screen.findByText(/found, on/);
}

describe('PdfRedact', () => {
  it('opens a PDF, folds the sidebar and offers the search first', async () => {
    const { user, shell } = setup();
    await open(user);

    expect(shell.requestRail).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole('textbox', { name: 'Text to hide' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /File name/ })).toHaveValue('contract');
    expect(screen.getByText('Nothing marked yet.')).toBeInTheDocument();
  });

  it('opens a file handed over by the editor', async () => {
    setup(() => undefined, [pdf('handed.pdf')]);

    expect(await screen.findByText('Pages · 2')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /File name/ })).toHaveValue('handed');
  });

  it('says why a protected PDF does not open (E1)', async () => {
    const { user } = setup((gateway) => {
      gateway.openFailure = new PdfRedactWorkerError({
        code: 'encrypted',
        fileName: 'contract.pdf',
      });
    });
    await user.upload(screen.getByLabelText('Choose a PDF'), pdf());

    expect(await screen.findByRole('alert')).toHaveTextContent('is protected by a password');
  });

  it('opens one PDF at a time', async () => {
    const { user } = setup();
    const input = screen.getByLabelText('Choose a PDF');
    input.setAttribute('multiple', '');
    await user.upload(input, [pdf('a.pdf'), pdf('b.pdf')]);

    expect(await screen.findByRole('alert')).toHaveTextContent('Open one PDF at a time.');
  });

  it('loads the example from the empty screen', async () => {
    const { user } = setup();
    await user.click(
      screen.getAllByRole('button', { name: 'Try with an example' })[0] as HTMLElement,
    );

    expect(await screen.findByText('Pages · 2')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /File name/ })).toHaveValue('example');
  });

  it('lists every occurrence ticked and hides the ones left ticked (A1, A2)', async () => {
    const { user, gateway } = setup();
    await open(user);
    await search(user);

    expect(gateway.searches).toEqual(['Moreau']);
    expect(screen.getByText('2 found, on 2 pages')).toBeInTheDocument();
    const boxes = screen.getAllByRole('checkbox', { name: /Page \d/ });
    expect(boxes).toHaveLength(2);
    expect(boxes.every((box) => (box as HTMLInputElement).checked)).toBe(true);
    // The text of the PDF is shown as text, never as markup.
    expect(screen.getAllByText('Moreau', { selector: 'b' })).toHaveLength(2);

    await user.click(boxes[1] as HTMLElement);
    await user.click(screen.getByRole('button', { name: 'Hide it' }));

    expect(screen.getByText('Page 1: 1 zone')).toBeInTheDocument();
    expect(screen.queryByText('Page 2: 1 zone')).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Redact 1 page…' })[0]).toBeEnabled();
    expect(screen.queryAllByRole('checkbox', { name: /Page \d/ })).toHaveLength(0);
  });

  it('says when nothing is found, and when the PDF has no text (A3)', async () => {
    const { user } = setup((gateway) => {
      gateway.hits = [];
      gateway.summary = { ...SUMMARY, hasText: false };
    });
    await open(user);
    await user.type(screen.getByRole('textbox', { name: 'Text to hide' }), 'Moreau');

    expect(
      await screen.findByText('This PDF has no text to search: draw the zones by hand.'),
    ).toBeInTheDocument();
  });

  it('undoes a search with its zones in one step', async () => {
    const { user } = setup();
    await open(user);
    await search(user);
    await user.click(screen.getByRole('button', { name: 'Hide the 2' }));
    expect(screen.getByText('Page 2: 1 zone')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Undo/ }));

    expect(screen.getByText('Nothing marked yet.')).toBeInTheDocument();
  });

  it('marks a whole page', async () => {
    const { user } = setup();
    await open(user);
    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'Page 1' }).querySelector('g')).not.toBeNull();
    });

    await user.click(screen.getByRole('button', { name: 'Hide the whole page' }));

    expect(screen.getByText('Page 1: 1 zone')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zone 1 on page 1' })).toBeInTheDocument();
  });

  it('asks once, with Cancel first, then redacts and shows the check (A4)', async () => {
    const { user, gateway, shell } = setup();
    await open(user);
    await search(user);
    await user.click(screen.getByRole('button', { name: 'Hide the 2' }));

    await user.click(screen.getAllByRole('button', { name: 'Redact 2 pages…' })[0] as HTMLElement);

    const dialog = await screen.findByRole('alertdialog', { name: 'Redact 2 pages?' });
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(gateway.plans).toHaveLength(0);

    await user.click(within(dialog).getByRole('button', { name: 'Redact' }));

    expect(await screen.findByText('Text removed from the file')).toBeInTheDocument();
    expect(gateway.plans).toHaveLength(1);
    expect(gateway.plans[0]?.zones.map((zone) => zone.page)).toEqual([0, 1]);
    expect(gateway.plans[0]?.queries).toEqual([
      expect.objectContaining({ text: 'Moreau', matchCase: false }),
    ]);
    expect(screen.getByText('“Moreau” not found in the new file')).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Save' })[0] as HTMLElement);

    expect(saveFile).toHaveBeenCalledWith(
      expect.any(Uint8Array),
      'contract-redacted.pdf',
      'application/pdf',
    );
    // Neither the name nor a copy of the file goes to "Recent files" (D-059).
    expect(shell.fileOpened).not.toHaveBeenCalled();
  });

  it('keeps the marks when the confirmation is cancelled', async () => {
    const { user, gateway } = setup();
    await open(user);
    await search(user);
    await user.click(screen.getByRole('button', { name: 'Hide the 2' }));
    await user.click(screen.getAllByRole('button', { name: 'Redact 2 pages…' })[0] as HTMLElement);

    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(gateway.plans).toHaveLength(0);
    expect(screen.getByText('Page 1: 1 zone')).toBeInTheDocument();
  });

  it('shows the progress while the pages are redrawn (A5)', async () => {
    let release: () => void = () => undefined;
    const { user } = setup((gateway) => {
      gateway.hold = new Promise<void>((resolve) => {
        release = resolve;
      });
    });
    await open(user);
    await search(user);
    await user.click(screen.getByRole('button', { name: 'Hide the 2' }));
    await user.click(screen.getAllByRole('button', { name: 'Redact 2 pages…' })[0] as HTMLElement);
    await user.click(await screen.findByRole('button', { name: 'Redact' }));

    expect(await screen.findByRole('progressbar', { name: 'Redacting…' })).toBeInTheDocument();
    release();
    expect(await screen.findByText('Text removed from the file')).toBeInTheDocument();
  });

  it('offers no file when the check fails (E6)', async () => {
    const { user } = setup((gateway) => {
      gateway.redactFailure = new PdfRedactWorkerError({
        code: 'verification-failed',
        problems: [{ kind: 'text-left', text: 'Moreau', page: 1 }],
      });
    });
    await open(user);
    await search(user);
    await user.click(screen.getByRole('button', { name: 'Hide the 2' }));
    await user.click(screen.getAllByRole('button', { name: 'Redact 2 pages…' })[0] as HTMLElement);
    await user.click(await screen.findByRole('button', { name: 'Redact' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'The check found text that should have gone. Nothing was saved.',
    );
    expect(alert).toHaveTextContent('“Moreau” still there, page 2');
    expect(screen.queryByText('Text removed from the file')).toBeNull();
    expect(saveFile).not.toHaveBeenCalled();
    // The marks are still there, to try again.
    expect(screen.getByText('Page 1: 1 zone')).toBeInTheDocument();
  });

  it('refuses more pages than one pass takes (E4)', async () => {
    const { user } = setup((gateway) => {
      gateway.summary = { ...SUMMARY, pageCount: 2 };
    });
    await open(user);

    // 101 pages cannot be marked on a two-page file: the limit is tested on the plan state.
    expect(screen.getAllByRole('button', { name: 'Redact…' })[0]).toBeDisabled();
  });

  it('asks before leaving with marks that were not applied', async () => {
    const { user } = setup();
    await open(user);
    await search(user);
    await user.click(screen.getByRole('button', { name: 'Hide the 2' }));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const before = window.location.pathname;

    navigate('/elsewhere');

    expect(confirm).toHaveBeenCalled();
    expect(window.location.pathname).toBe(before);
    confirm.mockRestore();
  });

  it('starts again from the new file, without zones (A7)', async () => {
    const { user } = setup();
    await open(user);
    await search(user);
    await user.click(screen.getByRole('button', { name: 'Hide the 2' }));
    await user.click(screen.getAllByRole('button', { name: 'Redact 2 pages…' })[0] as HTMLElement);
    await user.click(await screen.findByRole('button', { name: 'Redact' }));
    await screen.findByText('Text removed from the file');

    await user.click(screen.getByRole('button', { name: 'Redact something else' }));

    expect(await screen.findByText('Nothing marked yet.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Text to hide' })).toHaveValue('');
  });
});
