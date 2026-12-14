import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { CaseConverter, type ClipboardAccess } from './CaseConverter';
import { CaseConverterSession, type CasePreset } from './CaseConverterSession';

interface Setup {
  readonly locale?: Locale;
  readonly preset?: CasePreset;
  readonly clipboard?: ClipboardAccess | null;
}

function setup({ locale = 'en', preset = 'all', clipboard }: Setup = {}) {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const writer = clipboard === null ? undefined : (clipboard ?? { writeText });
  const session = new CaseConverterSession(preset);
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <CaseConverter preset={preset} session={session} clipboard={writer} />
    </LocaleContext.Provider>,
  );
  return { ...view, user, session, writeText };
}

const value = (name: string): HTMLElement => screen.getByLabelText(name, { selector: 'code' });
const field = (): HTMLElement => screen.getByRole('textbox', { name: 'Text' });

describe('CaseConverter', () => {
  it('shows the text in every case as it is typed', async () => {
    const { user } = setup();
    expect(screen.getAllByText('Nothing yet')).toHaveLength(11);
    await user.type(field(), 'XMLHttpRequest');
    expect(value('camelCase')).toHaveTextContent('xmlHttpRequest');
    expect(value('PascalCase')).toHaveTextContent('XmlHttpRequest');
    expect(value('snake_case')).toHaveTextContent('xml_http_request');
    expect(value('kebab-case')).toHaveTextContent('xml-http-request');
    expect(value('CONSTANT_CASE')).toHaveTextContent('XML_HTTP_REQUEST');
    expect(value('dot.case')).toHaveTextContent('xml.http.request');
    expect(value('path/case')).toHaveTextContent('xml/http/request');
    expect(value('lowercase')).toHaveTextContent('xmlhttprequest');
    expect(value('UPPERCASE')).toHaveTextContent('XMLHTTPREQUEST');
    expect(value('Title Case')).toHaveTextContent('Xml Http Request');
    expect(value('Sentence case')).toHaveTextContent('Xml http request');
  });

  it('converts a list line by line, and takes accents off identifiers on request', async () => {
    const { user } = setup();
    await user.type(field(), 'Élève{Enter}userName');
    expect(value('snake_case')).toHaveTextContent('élève_user_name');
    await user.click(screen.getByRole('checkbox', { name: /One line at a time/ }));
    expect(value('snake_case').textContent).toBe('élève\nuser_name');
    await user.click(screen.getByRole('checkbox', { name: /Remove accents/ }));
    expect(value('snake_case').textContent).toBe('eleve\nuser_name');
    expect(value('lowercase').textContent).toBe('élève\nusername');
  });

  it('clears the text and puts the focus back in the field', async () => {
    const { user } = setup();
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();
    await user.type(field(), 'abc');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(field()).toHaveValue('');
    expect(field()).toHaveFocus();
  });

  it('copies a case, and says so', async () => {
    const { user, writeText } = setup();
    expect(screen.getByRole('button', { name: 'Copy snake_case' })).toBeDisabled();
    await user.type(field(), 'hello world');
    await user.click(screen.getByRole('button', { name: 'Copy snake_case' }));
    expect(writeText).toHaveBeenLastCalledWith('hello_world');
    expect(
      within(screen.getByRole('button', { name: 'Copy snake_case' })).getByText('Copied'),
    ).toBeInTheDocument();
    expect(screen.getByText('snake_case copied.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy snake_case' }));
    expect(screen.getByRole('status')).toHaveTextContent('snake_case copied.');
  });

  it('cannot copy where there is no clipboard', async () => {
    const { user } = setup({ clipboard: null });
    await user.type(field(), 'abc');
    expect(screen.getByRole('button', { name: 'Copy snake_case' })).toBeDisabled();
  });

  it('keeps going when the clipboard refuses', async () => {
    const clipboard = { writeText: vi.fn(() => Promise.reject(new Error('denied'))) };
    const { user } = setup({ clipboard });
    await user.type(field(), 'abc');
    await user.click(screen.getByRole('button', { name: 'Copy snake_case' }));
    expect(screen.queryByText('snake_case copied.')).not.toBeInTheDocument();
  });

  it('marks the case of its address, and the address follows the choice', async () => {
    const { user } = setup({ preset: 'kebab' });
    const pressed = screen.getAllByRole('button', { pressed: true });
    expect(pressed).toHaveLength(1);
    expect(pressed[0]).toHaveAccessibleName('Highlight kebab-case');
    expect(screen.getByText('Chosen')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Highlight Title Case' }));
    expect(screen.getByRole('button', { name: 'Highlight Title Case' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(window.location.pathname).toBe('/developer/case/title-case');
  });

  it('marks no case on the main page', () => {
    setup();
    expect(screen.queryByText('Chosen')).not.toBeInTheDocument();
    expect(screen.queryAllByRole('button', { pressed: true })).toHaveLength(0);
  });

  it('follows another address of the tool', () => {
    const session = new CaseConverterSession('snake');
    const clipboard = { writeText: () => Promise.resolve() };
    const tree = (preset: CasePreset) => (
      <LocaleContext.Provider value="en">
        <CaseConverter preset={preset} session={session} clipboard={clipboard} />
      </LocaleContext.Provider>
    );
    const { rerender } = render(tree('snake'));
    rerender(tree('upper'));
    expect(session.getState().highlight).toBe('upper');
    expect(screen.getByRole('button', { name: 'Highlight UPPERCASE' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('keeps the small words of a French title in lower case, in French', async () => {
    const { user } = setup({ locale: 'fr' });
    await user.type(screen.getByRole('textbox', { name: 'Texte' }), 'le tour du monde');
    expect(value('Title Case')).toHaveTextContent('Le Tour du Monde');
    expect(value('minuscules')).toHaveTextContent('le tour du monde');
    expect(screen.getByRole('button', { name: 'Copier camelCase' })).toBeEnabled();
  });
});
