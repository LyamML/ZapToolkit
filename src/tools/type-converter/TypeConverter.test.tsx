import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import userEvent from '@testing-library/user-event';

import { converterHandoff } from '../../app/handoff/TextHandoff';
import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { saveFile } from '../../ui/saveFile';
import { CONVERTER_ALIASES } from './aliases';
import { exampleJson } from './example';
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
  const target = CONVERTER_ALIASES.find((candidate) => candidate.slug === slug)?.preset ?? 'java';
  const session = new TypeConverterSession(worker, {
    text: text ?? exampleJson(locale),
    target,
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
    expect(screen.getByRole('combobox', { name: 'From' })).toHaveValue('json');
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
