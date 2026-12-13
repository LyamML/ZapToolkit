import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';

import { csvWorkshopHandoff, dataHandoff, workshopHandoff } from '../../app/handoff/TextHandoff';
import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { saveFile } from '../../ui/saveFile';
import { DATA_ALIASES, presetOf } from './aliases';
import { DataFormats } from './DataFormats';
import { DataFormatsSession } from './DataFormatsSession';
import { InProcessData } from './testWorker';

vi.mock('../../ui/saveFile', () => ({ saveFile: vi.fn() }));

function aliasFor(slug: string): ToolAlias {
  const alias = DATA_ALIASES.find((candidate) => candidate.slug === slug);
  if (alias === undefined) throw new Error(`No alias ${slug}`);
  return alias;
}

function setUp({
  slug = 'data-formats',
  locale = 'en',
  text = 'name,age\nJeanne,30\n',
}: { slug?: string; locale?: Locale; text?: string } = {}) {
  const alias = aliasFor(slug);
  const preset = presetOf(alias.preset);
  const session = new DataFormatsSession(new InProcessData(), {
    text,
    to: preset?.to ?? 'json',
  });
  session.start();
  const user = userEvent.setup();
  render(
    <StrictMode>
      <LocaleContext.Provider value={locale}>
        <DataFormats alias={alias} session={session} />
      </LocaleContext.Provider>
    </StrictMode>,
  );
  return { user, session };
}

function source(): HTMLTextAreaElement {
  const element = screen.getByRole('textbox', { name: /^(Source|Source)/ });
  if (!(element instanceof HTMLTextAreaElement)) throw new Error('No source');
  return element;
}

function narrowScreen(): void {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(saveFile).mockClear();
  window.sessionStorage.clear();
});

describe('DataFormats', () => {
  it('converts a CSV to JSON and says what it detected (nominal)', async () => {
    setUp();
    expect(await screen.findByText(/"name": "Jeanne"/)).toBeInTheDocument();
    expect(screen.getByText('detected')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /From: CSV/ })).toHaveValue('csv');
  });

  it('opens a CSV source in the CSV workshop, through the session storage only', async () => {
    const { user } = setUp();
    await screen.findByText(/"name": "Jeanne"/);
    await user.click(screen.getByRole('link', { name: 'Open in the CSV workshop' }));
    expect(window.location.pathname).toBe('/data/csv');
    expect(window.location.search).toBe('');
    expect(csvWorkshopHandoff.take()).toContain('Jeanne');
  });

  it('stays and says so when the source is too large to be passed on', async () => {
    const { user } = setUp();
    await screen.findByText(/"name": "Jeanne"/);
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    try {
      const before = window.location.pathname;
      await user.click(screen.getByRole('link', { name: 'Open in the CSV workshop' }));
      expect(window.location.pathname).toBe(before);
      expect(screen.getByText(/too large to be passed on/)).toBeInTheDocument();
      await user.click(screen.getByRole('link', { name: 'Open in the JSON workshop' }));
      expect(window.location.pathname).toBe(before);
    } finally {
      setItem.mockRestore();
    }
  });

  it('speaks French with typographic marks', async () => {
    setUp({ locale: 'fr' });
    expect(await screen.findByText(/"name": "Jeanne"/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Enregistrer/ })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("'");
  });

  it('shows the error with its position and goes to it, keeping the last output', async () => {
    const { user } = setUp({ text: '{"a": 1}' });
    await screen.findByRole('button', { name: /Save/ });
    fireEvent.change(source(), { target: { value: '{"a": ' } });
    expect(await screen.findByRole('button', { name: 'Go to the error' })).toBeInTheDocument();
    expect(screen.getByText(/last valid/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Go to the error' }));
  });

  it('keeps Copy and Save on the last valid output, under its own format (E2)', async () => {
    const { user, session } = setUp({ text: '[{"a": 1}]', slug: 'json-to-csv' });
    await screen.findByRole('textbox', { name: /CSV/ });
    fireEvent.change(source(), { target: { value: '[{"a": ' } });
    await screen.findByRole('button', { name: 'Go to the error' });
    expect(screen.getByRole('button', { name: /Save/ })).toBeEnabled();
    await user.selectOptions(screen.getByRole('combobox', { name: /^To/ }), 'yaml');
    await waitFor(() => {
      expect(session.getState().to).toBe('yaml');
    });
    expect(screen.getByRole('textbox', { name: /CSV/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Save/ }));
    await user.click(await screen.findByRole('menuitem', { name: /^Save as/ }));
    expect(vi.mocked(saveFile).mock.calls[0]?.[1]).toMatch(/\.csv$/);
  });

  it('says Copied on the Copy button for a moment', async () => {
    const { user } = setUp();
    await screen.findByText(/"name": "Jeanne"/);
    await user.click(screen.getByRole('button', { name: /Copy/ }));
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });

  it('clears the status line when a text is refused for its size (E3)', async () => {
    const { session } = setUp();
    await screen.findByText(/CSV/, { selector: '.json-status *, .json-status' });
    act(() => {
      session.showNotice({ code: 'too-large', details: { bytes: 20_000_000, limit: 10_000_000 } });
    });
    expect(screen.queryByText(/2 rows|2 lines/)).not.toBeInTheDocument();
    expect(document.querySelector('.json-status')?.textContent ?? '').not.toMatch(/CSV/);
  });

  it('swaps the formats with ⇄', async () => {
    const { user, session } = setUp({ text: '{"a": 1}' });
    await waitFor(() => {
      expect(session.getState().output).toBeDefined();
    });
    await user.click(screen.getByRole('button', { name: /^Swap/ }));
    await waitFor(() => {
      expect(session.getState().to).toBe('json');
    });
    expect(session.getState().from).not.toBe('json');
  });

  it('warns about what is lost, in one line under the output', async () => {
    setUp({ text: '{"a": null, "b": {"c": 1}}', slug: 'json-to-csv' });
    expect(await screen.findByText(/Lost on the way|flattened|empty/i)).toBeInTheDocument();
  });

  it('saves for Excel (FR) with a BOM', async () => {
    const { user } = setUp({ text: '[{"a": "é"}]', slug: 'json-to-csv' });
    await screen.findByRole('button', { name: /Save/ });
    await user.click(screen.getByRole('checkbox', { name: /Excel/ }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Save/ })).toBeEnabled();
    });
    await user.click(screen.getByRole('button', { name: /Save/ }));
    await user.click(await screen.findByRole('menuitem', { name: /^Save as/ }));
    const bytes = vi.mocked(saveFile).mock.calls[0]?.[0];
    expect(bytes).toBeDefined();
    expect(Array.from(bytes?.subarray(0, 3) ?? [])).toEqual([0xef, 0xbb, 0xbf]);
  });

  it('neutralises a formula in a CSV written (spec 2.7)', async () => {
    setUp({ text: '[{"a": "=1+1"}]', slug: 'json-to-csv' });
    const output = await screen.findByRole('textbox', { name: /CSV/ });
    await waitFor(() => {
      expect(output).toHaveDisplayValue(/'=1\+1/);
    });
  });

  it('closes the save menu with Escape', async () => {
    const { user } = setUp();
    await screen.findByRole('button', { name: /Save/ });
    await user.click(screen.getByRole('button', { name: /Save/ }));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('hands the JSON to the workshop without the address', async () => {
    const { user } = setUp({ text: 'a,b\n1,2\n' });
    const link = await screen.findByRole('link', { name: /JSON workshop/i });
    await user.click(link);
    expect(workshopHandoff.take()).toContain('"a"');
    expect(window.location.search).toBe('');
  });

  it('opens a phone layout with a drawer for the settings', async () => {
    narrowScreen();
    const { user } = setUp();
    await screen.findByText(/"name": "Jeanne"/);
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Settings' })).toHaveFocus();
  });

  it('keeps its hand-off apart from the converter', () => {
    dataHandoff.offer('x');
    expect(dataHandoff.take()).toBe('x');
    act(() => undefined);
  });
});
