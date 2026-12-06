import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { converterHandoff } from '../../app/handoff/TextHandoff';
import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { JSON_LIMITS } from '../../engines/json/JsonLimits';
import { saveFile } from '../../ui/saveFile';
import { JsonWorkerError } from '../../workers/JsonWorkerClient';
import { jsonWorkshop } from './definition';
import { EXAMPLE_SCHEMA, exampleText } from './examples';
import { HIGHLIGHT_LIMIT } from './CodeEditor';
import { JsonWorkshop } from './JsonWorkshop';
import { JsonWorkshopSession, type JsonRequester } from './JsonWorkshopSession';
import { outputOf } from './output';
import { presetFor } from './presets';
import { readJsonFile } from './readJsonFile';
import { InProcessWorker } from './testWorker';

vi.mock('../../ui/saveFile', () => ({ saveFile: vi.fn() }));

function aliasFor(preset: string): ToolAlias {
  const alias = jsonWorkshop.aliases.find((candidate) => candidate.preset === preset);
  if (alias === undefined) {
    throw new Error(`No alias for ${preset}`);
  }
  return alias;
}

function newSession(preset: string, locale: Locale, worker: JsonRequester, text?: string) {
  const options = presetFor(preset);
  return new JsonWorkshopSession(worker, {
    text: text ?? exampleText(options.example, locale),
    tab: options.tab,
    schemaText: EXAMPLE_SCHEMA,
    words: { text: 'text', email: 'user@example.com' },
    settings: { schemaMode: options.schemaMode, sortKeys: options.sortKeys },
  });
}

function setUp({
  preset = 'text',
  locale = 'en',
  text,
  worker = new InProcessWorker(),
}: {
  preset?: string;
  locale?: Locale;
  text?: string;
  worker?: JsonRequester;
} = {}) {
  const session = newSession(preset, locale, worker, text);
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <JsonWorkshop alias={aliasFor(preset)} session={session} />
    </LocaleContext.Provider>,
  );
  return { user, session, view };
}

function editor(): HTMLTextAreaElement {
  const element = screen.getAllByRole('textbox', { name: 'JSON' })[0];
  if (!(element instanceof HTMLTextAreaElement)) throw new Error('No editor');
  return element;
}

/** A phone screen, as `useNarrow` reads it. */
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
});

describe('JsonWorkshop, text', () => {
  it('opens on the example, checked, with the six views', async () => {
    setUp();

    expect(await screen.findByText(/^Valid JSON · \d+ bytes$/)).toBeInTheDocument();
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      'Text',
      'Tree',
      'Table',
      'Query',
      'TypeScript',
      'Schema',
    ]);
    expect(screen.getByRole('tab', { name: 'Text' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Text');
    expect(editor().value).toContain('"project": "Zap"');
  });

  it('moves between the views with the arrow keys (tabs pattern)', async () => {
    const { user } = setUp();

    screen.getByRole('tab', { name: 'Text' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Tree' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Tree' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Schema' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Text' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowLeft}{Home}');
    expect(screen.getByRole('tab', { name: 'Text' })).toHaveFocus();
  });

  it('says where an invalid JSON breaks, goes to the error and repairs it (E1, E2)', async () => {
    const { user } = setUp({ text: '{\n  "a": \'x\'\n}' });

    const banner = await screen.findByRole('alert');
    expect(banner).toHaveTextContent('Line 2, column 8');
    expect(banner).toHaveTextContent('Texts are written between double quotes');
    // The place and the fault are read apart, not run together (U10).
    expect(within(banner).getByText(/Texts are written/)).not.toHaveTextContent('Line 2');
    expect(screen.getByText('Invalid JSON')).toBeInTheDocument();
    expect(editor()).toHaveAttribute('aria-invalid', 'true');

    await user.click(within(banner).getByRole('button', { name: 'Go to the error' }));
    expect(editor()).toHaveFocus();
    expect(editor().selectionStart).toBe(9);

    await user.click(within(banner).getByRole('button', { name: 'Repair' }));
    expect(await screen.findByText('Repaired:')).toBeInTheDocument();
    expect(editor().value).toBe('{\n  "a": "x"\n}');
    expect(await screen.findByText(/^Valid JSON/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(editor().value).toBe('{\n  "a": \'x\'\n}');
  });

  it('formats and minifies, Ctrl+Z undoing the rewrite (A2, A5)', async () => {
    const { user } = setUp({ text: '{"b":1,"a":2}' });
    await screen.findByText(/^Valid JSON/);

    await user.click(screen.getByRole('button', { name: 'Format' }));
    expect(editor().value).toBe('{\n  "b": 1,\n  "a": 2\n}');
    await user.click(screen.getByRole('radio', { name: '4 spaces' }));
    await user.click(screen.getByRole('checkbox', { name: 'Sort keys from A to Z' }));
    await user.click(screen.getByRole('button', { name: 'Format' }));
    expect(editor().value).toBe('{\n    "a": 2,\n    "b": 1\n}');

    await user.click(screen.getByRole('button', { name: 'Minify' }));
    expect(editor().value).toBe('{"a":2,"b":1}');
    editor().focus();
    await user.keyboard('{Control>}z{/Control}');
    expect(editor().value).toBe('{\n    "a": 2,\n    "b": 1\n}');
  });

  it('turns off the rewrites that need a valid JSON while it is broken', async () => {
    setUp({ text: '{"a": ' });
    await screen.findByText('Invalid JSON');

    expect(screen.getByRole('button', { name: 'Format' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Flatten' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Unescape' })).toBeEnabled();
  });

  it('copies the document and says so, briefly (A6)', async () => {
    const { user } = setUp();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');

    await user.click(screen.getByRole('button', { name: 'Copy' }));

    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('"project": "Zap"'));
    expect(await screen.findByText('Copied')).toBeInTheDocument();
  });

  it('saves the document as data.json, or under the name of the file opened', async () => {
    const { user, session } = setUp();
    await screen.findByText(/^Valid JSON/);

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(vi.mocked(saveFile).mock.lastCall?.slice(1)).toEqual([
      'data.json',
      'application/json;charset=utf-8',
    ]);

    act(() => {
      session.replaceText('{"id": 1}', 'orders.json');
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const bytes = vi.mocked(saveFile).mock.lastCall?.[0];
    expect(new TextDecoder().decode(bytes)).toBe('{"id": 1}');
    expect(vi.mocked(saveFile).mock.lastCall?.[1]).toBe('orders.json');
  });

  it('opens a JSON file, and refuses one that is not UTF-8 text (E6)', async () => {
    const { user } = setUp();
    const input = document.querySelector<HTMLInputElement>('.json-bar input[type="file"]');
    if (input === null) throw new Error('No file input');

    await user.upload(
      input,
      new File(['{"opened": true}'], 'mine.json', { type: 'application/json' }),
    );
    expect(await screen.findByDisplayValue('{"opened": true}')).toBeInTheDocument();

    await user.upload(input, new File([new Uint8Array([0xff, 0xfe, 0x00])], 'bad.json'));
    expect(await screen.findByText('This file is not a JSON text.')).toBeInTheDocument();
    expect(editor().value).toBe('{"opened": true}');
  });

  it('refuses a paste over 10 MB before it reaches the editor (E4)', async () => {
    setUp();
    const huge = 'a'.repeat(JSON_LIMITS.maxBytes + 1);

    fireEvent.paste(editor(), { clipboardData: { getData: () => huge } });

    expect(await screen.findByText(/Zap stops at 10 MB/)).toBeInTheDocument();
  });

  it('says so when the browser cannot run the worker (E9)', async () => {
    setUp({
      worker: { request: () => Promise.reject(new JsonWorkerError({ code: 'no-worker' })) },
    });

    expect((await screen.findAllByRole('alert'))[0]).not.toBeEmptyDOMElement();
  });

  it('loads the example again from the guide', async () => {
    const { user } = setUp({ text: '[]' });

    await user.click(screen.getByText('How it works'));
    await user.click(screen.getByRole('button', { name: 'Try with the example' }));

    expect(editor().value).toContain('"project": "Zap"');
  });
});

describe('JsonWorkshop, views', () => {
  it('shows the tree and sends the path of an item to the Query view (A10, A11)', async () => {
    const { user } = setUp({ preset: 'tree', text: '{"tools": [{"name": "Zap"}]}' });

    const tree = await screen.findByRole('tree', { name: 'Tree of the JSON' });
    expect(within(tree).getByText('"tools"')).toBeInTheDocument();
    tree.focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByText('$.tools')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Query' }));
    expect(screen.getByRole('tab', { name: 'Query' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('textbox', { name: 'JSONPath query' })).toHaveValue('$.tools');
  });

  it('shows the first array of objects as a table, with its path (A12)', async () => {
    setUp({ text: '{"tools": [{"id": "a", "ready": true}, {"id": "b"}]}' });
    await screen.findByText(/^Valid JSON/);
    fireEvent.click(screen.getByRole('tab', { name: 'Table' }));

    const table = await screen.findByRole('table', { name: 'Table of $.tools' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['#', 'id', 'ready']);
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    const panel = screen.getByRole('region', { name: 'Displayed table' });
    expect(within(panel).getByText('$.tools')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back to the first table' })).toBeNull();
  });

  it('opens a chosen array as a table, and goes back to the first one (A12)', async () => {
    const { user } = setUp({
      preset: 'tree',
      text: '{"lines": [{"a": 1}], "payments": [{"date": "x", "amount": 600}]}',
    });
    const tree = await screen.findByRole('tree', { name: 'Tree of the JSON' });
    await user.click(within(tree).getByText('"payments"'));
    await user.click(screen.getByRole('button', { name: 'View as a table' }));

    expect(screen.getByRole('tab', { name: 'Table' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('table', { name: 'Table of $.payments' })).toBeInTheDocument();
    const panel = screen.getByRole('region', { name: 'Displayed table' });
    expect(within(panel).getByText('Rows').nextElementSibling).toHaveTextContent('1');
    expect(within(panel).getByText('Columns').nextElementSibling).toHaveTextContent('2');

    await user.click(screen.getByRole('button', { name: 'Back to the first table' }));
    expect(await screen.findByRole('table', { name: 'Table of $.lines' })).toBeInTheDocument();
  });

  it('offers a table only for an array of objects', async () => {
    const { user } = setUp({ preset: 'tree', text: '{"n": [1, 2], "o": [{"a": 1}]}' });
    const tree = await screen.findByRole('tree', { name: 'Tree of the JSON' });
    await user.click(within(tree).getByText('"n"'));
    expect(screen.queryByRole('button', { name: 'View as a table' })).toBeNull();
    await user.click(within(tree).getByText('"o"'));
    expect(screen.getByRole('button', { name: 'View as a table' })).toBeInTheDocument();
  });

  it('shows the chosen value selected in the text (A13)', async () => {
    const text = '{"name": "Zap", "n": 1}';
    const { user } = setUp({ preset: 'tree', text });
    const tree = await screen.findByRole('tree', { name: 'Tree of the JSON' });
    await user.click(within(tree).getByText('"name"'));
    await user.click(screen.getByRole('button', { name: 'View in the text' }));

    expect(screen.getByRole('tab', { name: 'Text' })).toHaveAttribute('aria-selected', 'true');
    const area = editor();
    expect(area).toHaveFocus();
    expect(text.slice(area.selectionStart, area.selectionEnd)).toBe('"Zap"');
  });

  it('runs a JSONPath query and counts the results (2.3)', async () => {
    const { user } = setUp({ preset: 'query' });

    const query = screen.getByRole('textbox', { name: 'JSONPath query' });
    fireEvent.change(query, { target: { value: '$.tools[*].id' } });

    expect(await screen.findByText('3 results')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Result of the query' })).toHaveValue(
      '[\n  "pdf-organize",\n  "qr-code",\n  "json-workshop"\n]',
    );
    await user.click(screen.getByRole('radio', { name: 'Paths' }));
    expect(await screen.findByDisplayValue(/"\$\['tools'\]\[0\]\['id'\]"/)).toBeInTheDocument();
  });

  it('points at the column of a query that is not valid', async () => {
    setUp({ preset: 'query' });

    const query = screen.getByRole('textbox', { name: 'JSONPath query' });
    fireEvent.change(query, { target: { value: '$.tools[' } });

    expect(
      await screen.findByText(/^Column \d+: this JSONPath query is not valid\.$/),
    ).toBeInTheDocument();
  });

  it('gives the TypeScript types and saves them as data.ts (2.4)', async () => {
    const { user } = setUp({ preset: 'typescript', text: '{"id": 1, "tags": ["a"]}' });

    expect(await screen.findByDisplayValue(/export interface Root \{/)).toBeInTheDocument();
    await user.clear(screen.getByRole('textbox', { name: 'Name of the main type' }));
    await user.type(screen.getByRole('textbox', { name: 'Name of the main type' }), 'Order');
    expect(await screen.findByDisplayValue(/export interface Order \{/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(vi.mocked(saveFile).mock.lastCall?.[1]).toBe('data.ts');
  });

  it('hands the JSON to the type converter for other languages (D-055 § 1)', async () => {
    const { user } = setUp({ preset: 'typescript', text: '{"id": 1}' });

    const link = await screen.findByRole('link', { name: 'Other languages' });
    expect(link).toHaveAttribute('href', '/developer/convert');
    // A new tab has its own sessionStorage: nothing is left behind for later.
    fireEvent.click(link, { ctrlKey: true });
    fireEvent.click(link, { button: 1 });
    expect(converterHandoff.take()).toBeUndefined();
    await user.click(link);
    expect(converterHandoff.take()).toBe('{"id": 1}');
    expect(window.location.pathname).toBe('/developer/convert');
    expect(converterHandoff.take()).toBeUndefined();
  });

  it('checks the JSON against a schema and goes to the faulty line (2.5)', async () => {
    const { user } = setUp({ preset: 'schema-validate' });

    expect(await screen.findByText('Does not follow the schema')).toBeInTheDocument();
    expect(screen.getAllByText('2 errors').length).toBeGreaterThan(0);
    const line = screen.getByRole('button', { name: 'Line 19' });
    await user.click(line);
    expect(editor()).toHaveFocus();
  });

  it('creates a schema from the JSON', async () => {
    const { user } = setUp({ preset: 'schema-create', text: '{"id": 1}' });

    expect(
      await screen.findByDisplayValue(
        /"\$schema": "https:\/\/json-schema.org\/draft\/2020-12\/schema"/,
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(vi.mocked(saveFile).mock.lastCall?.[1]).toBe('data.schema.json');
  });

  it('creates an example from a schema and opens it in the Text view', async () => {
    const { user } = setUp({ preset: 'schema-example' });

    expect(await screen.findByText('Valid example for this schema')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open in the Text tab' }));

    expect(screen.getByRole('tab', { name: 'Text' })).toHaveAttribute('aria-selected', 'true');
    expect(editor().value).toContain('"project": "text"');
  });

  it('follows another address of the tool without leaving the page', async () => {
    const { session, view } = setUp();
    await screen.findByText(/^Valid JSON/);

    view.rerender(
      <LocaleContext.Provider value="en">
        <JsonWorkshop alias={aliasFor('typescript')} session={session} />
      </LocaleContext.Provider>,
    );

    expect(await screen.findByRole('tab', { name: 'TypeScript' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });
});

describe('JsonWorkshop, phone', () => {
  it('chooses the view in a list and keeps the settings in a drawer (mock-up, mobile)', async () => {
    narrowScreen();
    const { user } = setUp({ locale: 'fr' });

    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    const views = screen.getByRole('combobox', { name: 'Vue' });
    expect(within(views).getByRole('option', { name: 'Vue\u00a0: Texte' })).toBeInTheDocument();

    const settings = screen.getByRole('button', { name: 'Réglages' });
    expect(settings).toHaveAttribute('aria-expanded', 'false');
    await user.click(settings);
    expect(settings).toHaveAttribute('aria-expanded', 'true');
    const close = screen.getByRole('button', { name: 'Fermer' });
    expect(close).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Formater' })).toBeVisible();

    await user.keyboard('{Escape}');
    expect(settings).toHaveAttribute('aria-expanded', 'false');
    expect(settings).toHaveFocus();

    await user.selectOptions(views, 'tree');
    expect(await screen.findByRole('tree', { name: 'Arbre du JSON' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeInTheDocument();
  });

  it('closes the drawer with Escape, also after a change of view (U7)', async () => {
    narrowScreen();
    const { user } = setUp();
    const settings = screen.getByRole('button', { name: 'Settings' });
    await user.click(settings);
    await user.selectOptions(screen.getByRole('combobox', { name: 'View' }), 'tree');
    expect(settings).toHaveAttribute('aria-expanded', 'false');
    await user.click(settings);
    expect(settings).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');
    expect(settings).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('JsonWorkshop, accessibility', () => {
  it.each(['query', 'schema-example', 'text', 'typescript'])(
    'names every group of choices (%s)',
    async (preset) => {
      const { session } = setUp({ preset, text: '{"a": 1}' });
      await vi.waitFor(() => {
        expect(session.getState().valid).toBeDefined();
      });
      for (const group of screen.queryAllByRole('radiogroup')) {
        expect(group).toHaveAccessibleName();
      }
    },
  );

  it('reaches "Show all" of a long array with the keyboard', async () => {
    setUp({ preset: 'tree', text: JSON.stringify(Array.from({ length: 150 }, (_, n) => n)) });
    const showAll = await screen.findByRole('button', { name: 'Show all' });
    expect(showAll).not.toHaveAttribute('tabindex', '-1');
  });
});

describe('JsonWorkshop, large documents', () => {
  it('shows a large text plain, numbered from the count of the worker (U3)', async () => {
    const items = Array.from({ length: HIGHLIGHT_LIMIT / 4 }, (_, n) => String(n));
    const text = ['[', items.join(',' + String.fromCharCode(10)), ']'].join(
      String.fromCharCode(10),
    );
    const { session, view } = setUp({ text });
    await vi.waitFor(() => {
      expect(session.getState().doc.lineCount).toBe(items.length + 2);
    });
    expect(view.container.querySelector('.json-line')).toBeNull();
    const gutter = view.container.querySelector('.json-code-gutter');
    expect(gutter?.textContent.endsWith(String(items.length + 2))).toBe(true);
  });
});

describe('JsonWorkshop, keys and drops', () => {
  it('undoes and redoes with the keyboard from anywhere in the tool but a field (U2)', async () => {
    const { user, session } = setUp({ text: '{"a": 1}' });
    await screen.findByText(/^Valid JSON/);
    await user.click(screen.getByRole('button', { name: 'Minify' }));
    await screen.findByDisplayValue('{"a":1}');
    screen.getByRole('button', { name: 'Format' }).focus();
    await user.keyboard('{Control>}z{/Control}');
    expect(session.getState().text).toBe('{"a": 1}');
    await user.keyboard('{Control>}y{/Control}');
    expect(session.getState().text).toBe('{"a":1}');
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(session.getState().text).toBe('{"a":1}');
  });

  it('leaves Ctrl+Z to the other fields', async () => {
    const { user, session } = setUp({ preset: 'query', text: '{"a": 1}' });
    await vi.waitFor(() => {
      expect(session.getState().valid).toBeDefined();
    });
    session.replaceText('{"b": 2}');
    const query = screen.getByRole('textbox', { name: 'JSONPath query' });
    query.focus();
    await user.keyboard('{Control>}z{/Control}');
    expect(session.getState().text).toBe('{"b": 2}');
  });

  it('opens the first of several files, and says the others are left (U12)', async () => {
    const { session, view } = setUp({ text: '{}' });
    const files = [
      new File(['{"first": 1}'], 'a.json', { type: 'application/json' }),
      new File(['{"second": 2}'], 'b.json', { type: 'application/json' }),
    ];
    const panel = view.container.querySelector('.json-panel');
    if (panel === null) throw new Error('No panel');
    fireEvent.drop(panel, { dataTransfer: { files, types: ['Files'] } });
    expect(
      await screen.findByText('Only the first file is open: the others are ignored.'),
    ).toBeInTheDocument();
    expect(session.getState().text).toBe('{"first": 1}');
  });

  it('reads a file dropped on the schema as the schema (U5)', async () => {
    const { session } = setUp({ preset: 'schema-validate', text: '{"a": 1}' });
    await vi.waitFor(() => {
      expect(session.getState().valid).toBeDefined();
    });
    const file = new File(['{"type": "object"}'], 's.json', { type: 'application/json' });
    const zone = screen.getByRole('textbox', { name: 'JSON Schema' }).closest('.json-pane');
    if (zone === null) throw new Error('No schema pane');
    fireEvent.drop(zone, { dataTransfer: { files: [file], types: ['Files'] } });
    await vi.waitFor(() => {
      expect(session.getState().schemaText).toBe('{"type": "object"}');
    });
    expect(session.getState().text).toBe('{"a": 1}');
  });
});

describe('outputOf', () => {
  const session = () => newSession('text', 'en', new InProcessWorker(), '{"a": 1}');

  it('copies nothing from an empty document (E3)', () => {
    const state = { ...session().getState(), text: '  ' };
    expect(outputOf(state)).toBeUndefined();
  });

  it('copies the document on the views that show it', () => {
    const state = session().getState();
    expect(outputOf({ ...state, tab: 'tree' })).toEqual({ text: '{"a": 1}', kind: 'document' });
    expect(
      outputOf({
        ...state,
        tab: 'schema',
        settings: { ...state.settings, schemaMode: 'validate' },
      }),
    ).toEqual({
      text: '{"a": 1}',
      kind: 'document',
    });
  });

  it('copies what the other views made, once they have it', () => {
    const state = session().getState();
    expect(outputOf({ ...state, tab: 'query' })).toBeUndefined();
    expect(outputOf({ ...state, tab: 'typescript' })).toBeUndefined();
    expect(
      outputOf({
        ...state,
        tab: 'query',
        query: { expression: '$', result: { text: '[1]', count: 1, ranges: [] } },
      }),
    ).toEqual({ text: '[1]', kind: 'query' });
    expect(outputOf({ ...state, tab: 'schema', schemaOut: { result: { code: '{}' } } })).toEqual({
      text: '{}',
      kind: 'schema',
    });
    const example = { ...state.settings, schemaMode: 'example' as const };
    expect(
      outputOf({
        ...state,
        tab: 'schema',
        settings: example,
        sample: {
          result: {
            text: '{}',
            report: { valid: true, draft: '2020-12', draftFromSchema: false, issues: [], total: 0 },
            truncated: false,
          },
        },
      }),
    ).toEqual({ text: '{}', kind: 'example' });
  });
});

describe('readJsonFile', () => {
  it('reads UTF-8 text and drops the byte order mark', async () => {
    const bom = new Uint8Array([0xef, 0xbb, 0xbf]);
    const read = await readJsonFile(new Blob([bom, '{"a": "é"}']));
    expect(read).toEqual({ text: '{"a": "é"}' });
  });

  it('refuses a file over 10 MB before reading it', async () => {
    const big = {
      size: JSON_LIMITS.maxBytes + 1,
      arrayBuffer: () => Promise.reject(new Error('read')),
    };
    expect(await readJsonFile(big as unknown as Blob, 'schema')).toEqual({
      failure: { code: 'too-large', bytes: JSON_LIMITS.maxBytes + 1, which: 'schema' },
    });
  });

  it('refuses a file that is not text', async () => {
    expect(await readJsonFile(new Blob([new Uint8Array([0xc3, 0x28])]))).toEqual({
      failure: { code: 'not-text' },
    });
    expect(await readJsonFile(new Blob(['{"a"', new Uint8Array([0]), '}']))).toEqual({
      failure: { code: 'not-text' },
    });
  });
});
