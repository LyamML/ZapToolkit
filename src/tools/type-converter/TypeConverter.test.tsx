import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import userEvent from '@testing-library/user-event';

import { converterHandoff } from '../../app/handoff/TextHandoff';
import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { saveFile } from '../../ui/saveFile';
import { CONVERTER_ALIASES, presetOf } from './aliases';
import {
  EXAMPLE_JAVA,
  EXAMPLE_JSON_SCHEMA,
  EXAMPLE_TYPESCRIPT,
  exampleJson,
  exampleOf,
} from './example';
import { InProcessCodegen } from './testWorker';
import { TypeConverter } from './TypeConverter';
import TypeConverterPage from './TypeConverterPage';
import { TypeConverterSession, type CodegenRequester } from './TypeConverterSession';

vi.mock('../../ui/saveFile', () => ({ saveFile: vi.fn() }));

function aliasFor(slug: string): ToolAlias {
  const alias = CONVERTER_ALIASES.find((candidate) => candidate.slug === slug);
  if (alias === undefined) throw new Error(`No alias ${slug}`);
  return alias;
}

function setUp({
  slug = 'type-converter',
  locale = 'en',
  text,
  worker = new InProcessCodegen(),
}: {
  slug?: string;
  locale?: Locale;
  text?: string;
  worker?: CodegenRequester;
} = {}) {
  const alias = aliasFor(slug);
  const preset = presetOf(alias.preset);
  const session = new TypeConverterSession(worker, {
    text: text ?? exampleOf(preset?.source ?? 'json', locale),
    target: preset?.target ?? 'java',
  });
  session.start();
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <TypeConverter alias={alias} session={session} />
    </LocaleContext.Provider>,
  );
  return { user, session, view, alias };
}

function source(): HTMLTextAreaElement {
  const element = screen.getByRole('textbox', { name: 'Source' });
  if (!(element instanceof HTMLTextAreaElement)) throw new Error('No source');
  return element;
}

/** The text of a code pane, found by its name. */
function code(name: string): string {
  const element = screen.getByRole('textbox', { name });
  return element instanceof HTMLTextAreaElement ? element.value : '';
}

function toList(): HTMLSelectElement {
  const element = screen.getByRole('combobox', { name: 'To' });
  if (!(element instanceof HTMLSelectElement)) throw new Error('No list');
  return element;
}

function fromList(): HTMLSelectElement {
  const element = document.querySelector('.conv-pick select');
  if (!(element instanceof HTMLSelectElement)) throw new Error('No list');
  return element;
}

const JAVA = `@Data
public class Customer {
  private Long id;
  private String email;
  private Address address;
  public boolean isVip() { return false; }
}
`;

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

describe('TypeConverter', () => {
  it('opens on the example, written in Java (nominal)', async () => {
    setUp();

    expect(await screen.findByText(/^Valid JSON · \d+ classes$/)).toBeInTheDocument();
    expect(fromList()).toHaveAccessibleName('From: JSON, detected');
    expect(fromList()).toHaveValue('json');
    expect(screen.getByText('detected')).toBeInTheDocument();
    expect(toList()).toHaveValue('java');
    expect(source().value).toContain('{');
    expect(code('Generated Java')).toContain('public class Root');
    expect(screen.getByRole('complementary', { name: 'Options' })).toHaveTextContent(
      'Getters and setters',
    );
  });

  it('opens on the target of its address', async () => {
    setUp({ slug: 'json-to-go', text: '{"id": 1}' });

    expect(toList()).toHaveValue('go');
    expect(await screen.findByText('Valid JSON · 1 type')).toBeInTheDocument();
    expect(code('Generated Go')).toContain('type Root struct');
  });

  it('changes the language and shows its options (A1)', async () => {
    const { user } = setUp({ text: '{"id": 1}' });
    await screen.findByText(/^Valid JSON/);

    await user.selectOptions(toList(), 'python');
    expect(await screen.findByDisplayValue(/class Root\(BaseModel\):/)).toHaveAccessibleName(
      'Generated Python',
    );
    expect(screen.getByRole('radio', { name: 'Pydantic' })).toBeChecked();

    await user.click(screen.getByRole('radio', { name: 'dataclass' }));
    expect(await screen.findByDisplayValue(/@dataclass/)).toBeInTheDocument();
  });

  it('shows every language with its options', async () => {
    const { user } = setUp({ text: '{"id": 1, "at": "2026-12-06T10:00:00Z"}' });
    await screen.findByText(/^Valid JSON/);
    const panel = () => screen.getByRole('complementary', { name: 'Options' });

    await user.click(screen.getByRole('radio', { name: 'Lombok' }));
    expect(panel()).toHaveTextContent('@Data');
    await user.click(screen.getByRole('checkbox', { name: '@Builder' }));
    await user.click(screen.getByRole('radio', { name: 'Record' }));
    expect(panel()).not.toHaveTextContent('Generate');

    for (const [target, check] of [
      ['kotlin', 'Optional fields null by default'],
      ['csharp', 'Nullable types (?)'],
      ['go', 'Pointers for nullable values'],
      ['typescript', 'Read-only fields (readonly)'],
      ['zod', 'Export the types (z.infer)'],
      ['json-schema', 'Closed objects (additionalProperties: false)'],
    ] as const) {
      await user.selectOptions(toList(), target);
      const box = within(panel()).getByRole('checkbox', { name: check });
      const before = (box as HTMLInputElement).checked;
      await user.click(box);
      expect((box as HTMLInputElement).checked).toBe(!before);
    }
    await user.click(screen.getByRole('checkbox', { name: 'Recognise dates' }));
    expect(screen.getByRole('checkbox', { name: 'Recognise dates' })).not.toBeChecked();
  });

  it('renames the main type', async () => {
    const { user } = setUp({ text: '{"id": 1}' });
    await screen.findByText(/^Valid JSON/);

    const name = screen.getByRole('textbox', { name: 'Main type name' });
    await user.clear(name);
    await user.type(name, 'Order');
    expect(await screen.findByDisplayValue(/public class Order/)).toBeInTheDocument();
  });

  it('shows separate files in tabs and saves them as a ZIP (A3)', async () => {
    const { user } = setUp({ text: '{"id": 1, "owner": {"login": "a"}}' });
    await screen.findByText(/^Valid JSON/);

    await user.click(screen.getByRole('radio', { name: 'Separate files' }));
    const tabs = await screen.findAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Root.java', 'Owner.java']);
    expect(screen.getByText('2 files in the ZIP')).toBeInTheDocument();
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');

    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveAttribute('aria-labelledby', tabs[0]?.id);
    for (const tab of tabs) expect(tab).toHaveAttribute('aria-controls', panel.id);
    expect(within(panel).getByRole('textbox', { name: 'Root.java' })).toBeInTheDocument();

    tabs[0]?.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tabpanel')).toHaveAttribute(
      'aria-labelledby',
      screen.getByRole('tab', { name: 'Owner.java' }).id,
    );
    expect(screen.getByRole('tab', { name: 'Owner.java' })).toHaveFocus();
    expect(code('Owner.java')).toContain('public class Owner');
    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'Root.java' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{End}{ArrowLeft}{a}');
    await user.click(screen.getByRole('tab', { name: 'Owner.java' }));
    expect(screen.getByRole('button', { name: 'Copy Owner.java' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Save as ZIP' }));
    expect(vi.mocked(saveFile).mock.lastCall?.[1]).toBe('classes.zip');
  });

  it('saves one file under the name of its language', async () => {
    const { user } = setUp({ slug: 'json-to-kotlin', text: '{"id": 1}' });
    await screen.findByText(/^Valid JSON/);

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(vi.mocked(saveFile).mock.lastCall?.[1]).toBe('Root.kt');
  });

  it('copies the code and says so', async () => {
    const { user } = setUp({ text: '{"id": 1}' });
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await screen.findByText(/^Valid JSON/);

    await user.click(screen.getAllByRole('button', { name: 'Copy' })[0] as HTMLElement);
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('public class Root'));
    expect(await screen.findByText('Copied')).toBeInTheDocument();
  });

  it('keeps the last valid version while the JSON is broken, and goes to the error (E1)', async () => {
    const { user, session } = setUp({ text: '{"id": 1}' });
    await screen.findByText(/^Valid JSON/);

    act(() => {
      session.replaceText('{"id": 1,');
    });
    const banner = await screen.findByRole('alert');
    expect(banner).toHaveTextContent('Line 1');
    expect(screen.getByText('Invalid JSON')).toBeInTheDocument();
    expect(screen.getByText('Last valid version')).toBeInTheDocument();
    expect(code('Generated Java')).toContain('public class Root');
    expect(source()).toHaveAttribute('aria-invalid', 'true');

    await user.click(within(banner).getByRole('button', { name: 'Go to the error' }));
    expect(source()).toHaveFocus();
  });

  it('greys the output and turns copy and save off while another language is on its way', async () => {
    const inProcess = new InProcessCodegen();
    let hold = false;
    const worker: CodegenRequester = {
      request: (body) => (hold ? new Promise(() => undefined) : inProcess.request(body)),
    };
    const { user } = setUp({ text: '{"id": 1}', worker });
    await screen.findByText(/^Valid JSON/);
    const panel = document.querySelector('.json-pane.conv-output');
    expect(panel).toHaveAttribute('aria-busy', 'false');

    hold = true;
    await user.selectOptions(toList(), 'go');
    expect(panel).toHaveAttribute('aria-busy', 'true');
    expect(panel).toHaveClass('is-stale');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    for (const button of screen.getAllByRole('button', { name: 'Copy' })) {
      expect(button).toBeDisabled();
    }
  });

  it('tells a file notice and a fault in two banners, both read with the source', async () => {
    const { session } = setUp({ text: '{"id": 1}' });
    await screen.findByText(/^Valid JSON/);

    act(() => {
      session.replaceText('{"id": 1,');
      session.showNotice({ code: 'first-only' });
    });
    await screen.findByText('Invalid JSON');
    const banners = screen.getAllByRole('alert');
    expect(banners).toHaveLength(2);
    const ids = banners.map((banner) => banner.id);
    expect(new Set(ids).size).toBe(2);
    expect(source().getAttribute('aria-describedby')?.split(' ').sort()).toEqual([...ids].sort());
  });

  it('tells a limit in a banner (E4)', async () => {
    setUp({ text: '['.repeat(70) + ']'.repeat(70) });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This JSON is nested more than 64 levels deep.',
    );
  });

  it('refuses a pasted text over 2 MB (E3)', async () => {
    setUp({ text: '{"id": 1}' });
    await screen.findByText(/^Valid JSON/);

    const big = `"${'a'.repeat(2 * 1024 * 1024)}"`;
    fireEvent.paste(source(), { clipboardData: { getData: () => big } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Zap stops at 2 MB');
  });

  it('opens a chosen file (2.1, point 2)', async () => {
    const { user, view } = setUp({ text: '{"id": 1}' });
    await screen.findByText(/^Valid JSON/);

    const input = view.container.querySelector('input[type="file"]');
    if (!(input instanceof HTMLInputElement)) throw new Error('No file input');
    await user.upload(input, new File(['{"count": 2}'], 'data.json', { type: 'application/json' }));
    expect(
      await screen.findByDisplayValue(/private long count;|private int count;/),
    ).toBeInTheDocument();
  });

  it('loads the example again from the help', async () => {
    const { user } = setUp({ text: '{}' });

    await user.click(screen.getByRole('button', { name: 'Try with the example' }));
    expect(source().value).toBe(exampleJson('en'));
  });

  it('follows another address of the tool', async () => {
    const { session, view } = setUp({ text: '{"id": 1}' });
    await screen.findByText(/^Valid JSON/);

    view.rerender(
      <LocaleContext.Provider value="en">
        <TypeConverter alias={aliasFor('json-to-zod')} session={session} />
      </LocaleContext.Provider>,
    );
    expect(toList()).toHaveValue('zod');
  });

  it('speaks French, with a no-break space before the colon', async () => {
    setUp({ locale: 'fr', text: '{"id": 1, "owner": {"a": 1}}' });

    expect(await screen.findByText('JSON valide · 2 classes')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Vers' })).toHaveValue('java');
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeInTheDocument();
  });

  it('gives the focus back to ⇄ on a phone once swapped', async () => {
    narrowScreen();
    const { user } = setUp({ text: '{"id": 1}' });
    await screen.findByText(/^Valid JSON/);

    await user.click(screen.getByRole('button', { name: 'Swap' }));
    expect(screen.getByRole('button', { name: 'Swap' })).toHaveFocus();
  });

  it('puts the options in a drawer on a phone', async () => {
    narrowScreen();
    const { user } = setUp({ text: '{"id": 1}' });
    await screen.findByText(/^Valid JSON/);

    const options = screen.getByRole('button', { name: 'Options' });
    expect(options).toHaveAttribute('aria-expanded', 'false');
    await user.click(options);
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(options).toHaveFocus();
    expect(options).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByLabelText('Open a file')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(vi.mocked(saveFile)).toHaveBeenCalled();
  });

  it('says when the browser cannot start the worker (E10)', async () => {
    vi.stubGlobal('Worker', undefined);
    render(
      <LocaleContext.Provider value="en">
        <TypeConverterPage alias={aliasFor('type-converter')} />
      </LocaleContext.Provider>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your browser cannot run this processing here.',
    );
  });

  it('starts one worker only, even when React builds the page twice (review of lot 1)', async () => {
    const started: string[] = [];
    class FakeWorker {
      constructor() {
        started.push('worker');
      }
      addEventListener(): void {}
      postMessage(): void {}
      terminate(): void {}
    }
    vi.stubGlobal('Worker', FakeWorker);
    render(
      <StrictMode>
        <LocaleContext.Provider value="en">
          <TypeConverterPage alias={aliasFor('type-converter')} />
        </LocaleContext.Provider>
      </StrictMode>,
    );
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    expect(started).toEqual(['worker']);
  });

  it('opens on the JSON handed over by the workshop, once', () => {
    vi.stubGlobal('Worker', undefined);
    converterHandoff.offer('{"handed": true}');
    const first = render(
      <LocaleContext.Provider value="en">
        <TypeConverterPage alias={aliasFor('type-converter')} />
      </LocaleContext.Provider>,
    );
    expect(source().value).toBe('{"handed": true}');
    first.unmount();

    render(
      <LocaleContext.Provider value="en">
        <TypeConverterPage alias={aliasFor('type-converter')} />
      </LocaleContext.Provider>,
    );
    expect(source().value).toBe(exampleJson('en'));
  });
});

describe('TypeConverter, from code (lot 2)', () => {
  it('detects Java, reads it, and tells what it loses', async () => {
    const { session } = setUp({ text: '{"id": 1}' });
    await screen.findByText(/^Valid JSON/);

    act(() => {
      session.replaceText(JAVA);
    });
    expect(await screen.findByText('Java read · 1 class')).toBeInTheDocument();
    expect(fromList()).toHaveValue('java');
    expect(fromList()).toHaveAccessibleName('From: Java, detected');
    expect(toList()).toHaveValue('json-example');
    expect(code('Generated Example JSON')).toContain('"email": "jeanne@example.com"');
    expect(document.querySelector('.conv-loss')).toHaveTextContent(
      'Not carried over: 1 method (isVip), @Data. Unknown type: Address.',
    );
    expect(screen.getByRole('heading', { name: 'Values' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Main type name')).not.toBeInTheDocument();
  });

  it('offers only the types a code source can become, examples in their own group', async () => {
    setUp({ text: JAVA });
    await screen.findByText(/^Java read/);
    const values = [...toList().options].map((option) => option.value);
    expect(values).not.toContain('java');
    expect(values.at(-1)).toBe('json-example');
    expect(within(toList()).getByRole('group', { name: 'Data' })).toBeInTheDocument();
  });

  it('keeps a "From" chosen by hand over the detection', async () => {
    const { user, session } = setUp({ text: JAVA });
    await screen.findByText(/^Java read/);

    await user.selectOptions(fromList(), 'typescript');
    expect(fromList()).toHaveAccessibleName('From');
    expect(screen.queryByText('detected')).not.toBeInTheDocument();
    // Typing keeps it; a file or an example would detect again.
    act(() => {
      session.setText('{"id": 1}');
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(fromList()).toHaveValue('typescript');
  });

  it('swaps JSON to Java into Java to an example JSON (A13)', async () => {
    const { user } = setUp({ text: '{"id": 1}' });
    await screen.findByText(/^Valid JSON/);

    const swapButton = screen.getByRole('button', { name: 'Swap' });
    expect(swapButton).toHaveAttribute('title', 'Java to Example JSON');
    await user.click(swapButton);
    expect(source().value).toContain('public class Root');
    expect(fromList()).toHaveValue('java');
    expect(toList()).toHaveValue('json-example');
    expect(await screen.findByText(/^Java read/)).toBeInTheDocument();
    expect(code('Generated Example JSON')).toContain('"id": 1');
  });

  it('turns the swap off toward a language Zap does not read, and says so', async () => {
    const { user } = setUp({ text: '{"id": 1}' });
    await screen.findByText(/^Valid JSON/);

    await user.selectOptions(toList(), 'kotlin');
    const swapButton = screen.getByRole('button', { name: 'Swap' });
    expect(swapButton).toHaveAttribute('aria-disabled', 'true');
    expect(swapButton).toHaveAttribute('title', 'Zap does not read Kotlin yet.');
  });

  it('says a language is not read yet, with no output', async () => {
    setUp({ text: 'from dataclasses import dataclass\n\n@dataclass\nclass Tool:\n    id: str\n' });

    expect(await screen.findByText('Python is not supported yet.')).toBeInTheDocument();
    expect(fromList()).toHaveValue('');
    expect(fromList()).toHaveDisplayValue('Choose');
    const swapButton = screen.getByRole('button', { name: 'Swap' });
    expect(swapButton).toHaveAttribute('aria-disabled', 'true');
    // Never "Java to Choose": no language, no direction.
    expect(swapButton).toHaveAttribute('title', 'Swap');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(
      screen.getByText('Python is not supported yet.').closest('[role=status]'),
    ).not.toBeNull();
  });

  it('says a text is no language at all', async () => {
    setUp({ text: 'hello there' });
    expect(await screen.findByText('Language not recognised.')).toBeInTheDocument();
  });

  it('tells where a declaration breaks, and goes there', async () => {
    const { user } = setUp({ text: 'interface {\n  a: string;\n' });

    const sentence = await screen.findByText('This declaration cannot be read.');
    const banner = sentence.closest('[role=alert]');
    if (!(banner instanceof HTMLElement)) throw new Error('No banner');
    expect(banner).toHaveTextContent(/Line \d+, column \d+/);
    await user.click(within(banner).getByRole('button', { name: 'Go to the error' }));
    expect(source()).toHaveFocus();
  });

  it('says when code holds no class (E8)', async () => {
    setUp({ text: 'export type Id = string;\nexport type Name = string;\n' });
    expect(await screen.findByText('No type found in this TypeScript.')).toBeInTheDocument();
  });

  it('opens a Java address on the Java example, main type to choose', async () => {
    const { user } = setUp({ slug: 'java-to-json' });

    expect(await screen.findByText('Java read · 2 records, 1 enum')).toBeInTheDocument();
    expect(code('Generated Example JSON')).toContain('"status": "PENDING"');
    const mainType = screen.getByRole('combobox', { name: 'Main type' });
    if (!(mainType instanceof HTMLSelectElement)) throw new Error('No list');
    expect([...mainType.options].map((option) => option.value)).toEqual(['Order', 'Line']);
    await user.selectOptions(mainType, 'Line');
    await vi.waitFor(() => {
      expect(code('Generated Example JSON')).toMatch(/^\{\n {2}"sku"/);
    });
    await user.click(screen.getByRole('radio', { name: 'Tab' }));
    await vi.waitFor(() => {
      expect(code('Generated Example JSON')).toContain('\t"sku"');
    });
  });

  it('names the fields as in the code or the JSON, and reads Java as asked', async () => {
    const { user } = setUp({ slug: 'java-to-typescript' });
    expect(await screen.findByDisplayValue(/created_at: string;/)).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'As in the Java' }));
    expect(await screen.findByDisplayValue(/createdAt: string;/)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Nullable object types (| null)' }));
    expect(await screen.findByDisplayValue(/customerEmail: string \| null;/)).toBeInTheDocument();
  });

  it('follows an address from code: its example and its target', async () => {
    const { session, view } = setUp({ text: '{"id": 1}' });
    await screen.findByText(/^Valid JSON/);

    view.rerender(
      <LocaleContext.Provider value="en">
        <TypeConverter alias={aliasFor('typescript-to-zod')} session={session} />
      </LocaleContext.Provider>,
    );
    expect(toList()).toHaveValue('zod');
    expect(source().value).toBe(EXAMPLE_TYPESCRIPT);
    expect(await screen.findByText(/^TypeScript read · 2 interfaces/)).toBeInTheDocument();
  });

  it('loads the example of the source shown from the help', async () => {
    const { user } = setUp({ text: JAVA });
    await screen.findByText(/^Java read/);

    await user.click(screen.getByRole('button', { name: 'Try with the example' }));
    expect(source().value).toBe(EXAMPLE_JAVA);
  });

  it('speaks French: the swap and the losses', async () => {
    setUp({ locale: 'fr', text: JAVA });

    expect(await screen.findByText('Java lu · 1 classe')).toBeInTheDocument();
    expect(fromList()).toHaveAccessibleName('De\u00a0: Java, détecté');
    expect(screen.getByRole('button', { name: 'Inverser' })).toHaveAttribute(
      'title',
      'JSON d’exemple vers Java',
    );
    expect(document.querySelector('.conv-loss')?.textContent).toBe(
      'Non repris\u00a0: 1 méthode (isVip), @Data. Type inconnu\u00a0: Address.',
    );
  });
});

describe('TypeConverter, from a JSON Schema (lot 3)', () => {
  it('opens a schema address on the schema example, written in Java', async () => {
    setUp({ slug: 'json-schema-to-java' });

    expect(await screen.findByText('JSON Schema read · 2 classes, 1 enum')).toBeInTheDocument();
    expect(source().value).toBe(EXAMPLE_JSON_SCHEMA);
    expect(fromList()).toHaveValue('json-schema');
    expect(fromList()).toHaveAccessibleName('From: JSON Schema, detected');
    expect(toList()).toHaveValue('java');
    expect(code('Generated Java')).toContain('public class Order');
    expect(code('Generated Java')).toContain('public enum Status');
    expect(document.querySelector('.conv-loss')).toBeNull();
    // The schema names its keys; its title, when it has one, names its main type.
    expect(screen.getByLabelText('Main type name')).toHaveAccessibleDescription(
      'Used when the schema has no title.',
    );
    expect(screen.queryByText('Reading the JSON')).not.toBeInTheDocument();
    expect(screen.queryByText('Field names')).not.toBeInTheDocument();
    const values = [...toList().options].map((option) => option.value);
    expect(values).not.toContain('json-schema');
    expect(values).toContain('json-example');
  });

  it('writes the example JSON from the values the schema gives', async () => {
    const { user } = setUp({ slug: 'json-schema-to-typescript' });
    expect(await screen.findByDisplayValue(/lines: Line\[\];/)).toBeInTheDocument();
    await user.selectOptions(toList(), 'json-example');
    await vi.waitFor(() => {
      expect(code('Generated Example JSON')).toContain('"total": 42.5');
    });
  });

  it('tells what a schema loses, external references apart', async () => {
    setUp({
      text: JSON.stringify({
        $schema: 'https://json-schema.org/draft/2020-12/schema',
        type: 'object',
        properties: {
          a: { $ref: 'https://example.com/a.json' },
          b: { type: 'string', not: { const: 'x' } },
        },
      }),
    });
    await screen.findByText(/^JSON Schema read/);
    expect(document.querySelector('.conv-loss')).toHaveTextContent(
      'Not carried over: not. Reference not followed: https://example.com/a.json.',
    );
  });

  it('tells a schema it cannot read, and a broken one as a JSON', async () => {
    const { session } = setUp({ text: '{"$schema": "x", "type": "strng"}' });
    expect(await screen.findByText('Unknown type in this JSON Schema: strng.')).toBeInTheDocument();
    act(() => {
      session.setText('{"$schema": "x", "type": ');
    });
    expect(await screen.findByText('Invalid JSON')).toBeInTheDocument();
    expect(fromList()).toHaveValue('json-schema');
  });

  it('swaps a schema to Java into Java to a schema', async () => {
    const { user } = setUp({ slug: 'json-schema-to-java' });
    await screen.findByText(/^JSON Schema read/);

    const swapButton = screen.getByRole('button', { name: 'Swap' });
    expect(swapButton).toHaveAttribute('title', 'Java to JSON Schema');
    await user.click(swapButton);
    expect(fromList()).toHaveValue('java');
    expect(toList()).toHaveValue('json-schema');
    expect(await screen.findByText(/^Java read/)).toBeInTheDocument();
    expect(code('Generated JSON Schema')).toContain('"$schema"');
  });

  it('can be chosen by hand in "From"', async () => {
    const { user } = setUp({ text: '{"type": "object", "properties": {"a": {"type": "string"}}}' });
    await screen.findByText(/^JSON Schema read/);
    await user.selectOptions(fromList(), 'json');
    expect(await screen.findByText(/^Valid JSON/)).toBeInTheDocument();
    await user.selectOptions(fromList(), 'json-schema');
    expect(await screen.findByText(/^JSON Schema read · 1 class/)).toBeInTheDocument();
  });

  it('tells a reference to a missing definition, in both languages', async () => {
    const text = JSON.stringify({
      type: 'object',
      properties: { a: { $ref: '#/$defs/Nope' } },
    });
    setUp({ text });
    await screen.findByText(/^JSON Schema read/);
    expect(document.querySelector('.conv-loss')).toHaveTextContent(
      'Reference not found: #/$defs/Nope.',
    );
    cleanup();
    setUp({ locale: 'fr', text });
    await screen.findByText(/^Schéma JSON lu/);
    expect(document.querySelector('.conv-loss')?.textContent).toBe(
      'Référence introuvable\u00a0: #/$defs/Nope.',
    );
  });

  it('says the example values come from the schema first', async () => {
    const { user } = setUp({ slug: 'json-schema-to-java' });
    await screen.findByText(/^JSON Schema read/);
    await user.selectOptions(toList(), 'json-example');
    expect(
      await screen.findByText(/^Those the schema gives first \(examples, default, const\)/),
    ).toBeInTheDocument();
  });

  it('names the swap after the target it gives', async () => {
    setUp({ locale: 'fr', text: '{"a": 1}' });
    await screen.findByText(/^JSON valide/);
    expect(screen.getByRole('button', { name: 'Inverser' })).toHaveAttribute(
      'title',
      'Java vers JSON d’exemple',
    );
  });

  it('speaks French', async () => {
    setUp({ locale: 'fr', slug: 'json-schema-to-java' });
    expect(await screen.findByText('Schéma JSON lu · 2 classes, 1 enum')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Inverser' })).toHaveAttribute(
      'title',
      'Java vers JSON Schema',
    );
  });
});
