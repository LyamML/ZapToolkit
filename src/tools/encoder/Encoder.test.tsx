import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { forgedPng } from '../../engines/image/forgedFiles';
import { saveFile } from '../../ui/saveFile';
import { DEFAULT_START, ENCODER_ALIASES, presetOf } from './aliases';
import { Encoder } from './Encoder';
import { EncoderSession } from './EncoderSession';
import { InProcessEncoding } from './testWorker';

vi.mock('../../ui/saveFile', () => ({ saveFile: vi.fn() }));

const EXAMPLE_B64 = 'Q2Fmw6kgY3LDqG1lIMOgIDIg4oKsIOKckw==';

function aliasFor(slug: string): ToolAlias {
  const alias = ENCODER_ALIASES.find((candidate) => candidate.slug === slug);
  if (alias === undefined) throw new Error(`No alias ${slug}`);
  return alias;
}

function setUp({ slug = 'encoder', locale = 'en' }: { slug?: string; locale?: Locale } = {}) {
  const alias = aliasFor(slug);
  const session = new EncoderSession(
    new InProcessEncoding(),
    presetOf(alias.preset) ?? DEFAULT_START,
  );
  session.start();
  const user = userEvent.setup();
  const view = render(
    <StrictMode>
      <LocaleContext.Provider value={locale}>
        <Encoder alias={alias} session={session} />
      </LocaleContext.Provider>
    </StrictMode>,
  );
  return { user, session, view };
}

function field(name: RegExp): HTMLTextAreaElement {
  const element = screen.getAllByRole('textbox', { name })[0];
  if (!(element instanceof HTMLTextAreaElement)) throw new Error('No text field');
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

describe('Encoder', () => {
  it('opens on the example, encoded in Base64, with its sizes (2.1)', async () => {
    setUp();
    expect(field(/^Text$/)).toHaveValue('Café crème à 2 € ✓');
    await waitFor(() => {
      expect(field(/^Base64$/)).toHaveValue(EXAMPLE_B64);
    });
    expect(screen.getByText('25 bytes → 36 characters')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Format' })).toHaveValue('base64');
    expect(screen.getByRole('tab', { name: 'Text' })).toHaveAttribute('aria-selected', 'true');
  });

  it('speaks French, with its own status line', async () => {
    setUp({ locale: 'fr' });
    expect(await screen.findByText('25 octets → 36 caractères')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("'");
  });

  it('follows the typing, and copies the result (2.1)', async () => {
    const { user } = setUp();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    await user.clear(field(/^Text$/));
    await user.type(field(/^Text$/), 'foo');
    await waitFor(() => {
      expect(field(/^Base64$/)).toHaveValue('Zm9v');
    });
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledWith('Zm9v');
    expect(await screen.findAllByText('Copied')).not.toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(saveFile).toHaveBeenCalledWith(expect.anything(), 'encode.txt', expect.any(String));
  });

  it('changes the coding, and the example with it (A1)', async () => {
    const { user } = setUp();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Format' }), 'hex');
    await waitFor(() => {
      expect(field(/^Hexadecimal$/)).toHaveValue(
        '43 61 66 c3 a9 20 63 72 c3 a8 6d 65 20 c3 a0 20 32 20 e2 82 ac 20 e2 9c 93',
      );
    });
    await user.click(screen.getByRole('checkbox', { name: 'Uppercase' }));
    await waitFor(() => {
      expect(field(/^Hexadecimal$/).value).toMatch(/^43 61 66 C3 A9/u);
    });
    await user.click(screen.getByRole('radio', { name: 'None' }));
    await waitFor(() => {
      expect(field(/^Hexadecimal$/).value).toMatch(/^436166C3A9/u);
    });
  });

  it('decodes: the output becomes the input (A2)', async () => {
    const { user } = setUp();
    await waitFor(() => {
      expect(field(/^Base64$/)).toHaveValue(EXAMPLE_B64);
    });
    await user.click(screen.getByRole('radio', { name: 'Decode' }));
    await waitFor(() => {
      expect(field(/^Text$/)).toHaveValue('Café crème à 2 € ✓');
    });
    expect(field(/^Base64$/)).toHaveValue(EXAMPLE_B64);
    expect(screen.getByText('36 characters → 25 bytes, UTF-8 text')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Swap: encode the result' }));
    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'Encode' })).toBeChecked();
    });
  });

  it('places a fault, keeps the last valid result and shows it in the input (E2)', async () => {
    const { user } = setUp({ slug: 'base64-decode' });
    await waitFor(() => {
      expect(field(/^Text$/)).toHaveValue('Café crème à 2 € ✓');
    });
    const input = field(/^Base64$/);
    fireEvent.change(input, { target: { value: 'Q2Fmw6kgY3L$qG1lIMOgIDIg4oKsIOKckw==' } });
    expect(
      await screen.findByText('“$” at position 12 isn’t a Base64 character.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Last valid result')).toBeInTheDocument();
    expect(screen.getByText('Error at position 12')).toBeInTheDocument();
    expect(field(/^Text$/)).toHaveValue('Café crème à 2 € ✓');
    expect(screen.getByRole('button', { name: 'Copy' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Show in the input' }));
    expect(input.selectionStart).toBe(11);
    expect(input.selectionEnd).toBe(12);
    expect(input).toHaveFocus();
  });

  it('shows bytes that are not UTF-8 in hex, and saves them (E3)', async () => {
    const { user } = setUp({ slug: 'base64-decode' });
    fireEvent.change(field(/^Base64$/), { target: { value: '//79' } });
    expect(
      await screen.findByText(
        'These bytes aren’t UTF-8 text (byte 1). Here they are in hexadecimal.',
      ),
    ).toBeInTheDocument();
    expect(field(/^Text$/)).toHaveValue('ff fe fd');
    await user.click(screen.getByRole('button', { name: 'Save as a file' }));
    expect(saveFile).toHaveBeenCalledWith(
      new Uint8Array([0xff, 0xfe, 0xfd]),
      'decoded.bin',
      'application/octet-stream',
    );
  });

  it('offers the File tab for a Base64 that holds an image (A6)', async () => {
    const { user } = setUp({ slug: 'base64-decode' });
    fireEvent.change(field(/^Base64$/), { target: { value: 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAAD' } });
    await user.click(await screen.findByRole('button', { name: 'View as a file' }));
    expect(screen.getByRole('tab', { name: 'File' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('PNG image')).toBeInTheDocument();
    expect(screen.getByText('2 × 3 px')).toBeInTheDocument();
    expect(screen.getByText('decoded.png')).toBeInTheDocument();
  });

  it('decodes a data URI to an image card, preview by a blob address (A5)', async () => {
    const created: Blob[] = [];
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: (blob: Blob) => {
        created.push(blob);
        return 'blob:preview';
      },
      revokeObjectURL: vi.fn(),
    });
    const { user } = setUp({ slug: 'base64-to-image' });
    const input = field(/^Base64 or data URI$/);
    fireEvent.change(input, {
      target: { value: 'data:image/jpeg;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAAD' },
    });
    const image = await screen.findByRole('img', { name: 'Preview of the decoded image' });
    expect(image).toHaveAttribute('src', 'blob:preview');
    expect(created[0]?.type).toBe('image/png');
    expect(screen.getByText('Labelled image/jpeg, read as image/png.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save the file' }));
    expect(saveFile).toHaveBeenCalledWith(expect.anything(), 'decoded.png', 'image/png');
    fireEvent.error(image);
    expect(await screen.findByText('No preview for this image.')).toBeInTheDocument();
  });

  it('shows an unknown file without a preview (E8)', async () => {
    setUp({ slug: 'base64-to-image' });
    fireEvent.change(field(/^Base64 or data URI$/), { target: { value: 'AAECAw==' } });
    expect(await screen.findByText('Unknown type')).toBeInTheDocument();
    expect(screen.getByText('decoded.bin')).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('turns a file into a data URI (A4)', async () => {
    vi.stubGlobal('URL', { ...URL, createObjectURL: () => 'blob:x', revokeObjectURL: vi.fn() });
    const { user } = setUp({ slug: 'image-to-base64' });
    expect(screen.getByText('Drop a file')).toBeInTheDocument();
    const file = new File([forgedPng([])], 'logo.png', { type: 'image/png' });
    await user.upload(screen.getByLabelText('Choose a file'), file);
    expect(await screen.findByText('logo.png')).toBeInTheDocument();
    await waitFor(() => {
      expect(field(/^Data URI$/).value).toMatch(/^data:image\/png;base64,iVBORw0KGgo/u);
    });
    expect(screen.getByRole('checkbox', { name: 'URL-safe (base64url)' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Remove the file' }));
    expect(await screen.findByText('Drop a file')).toBeInTheDocument();
  });

  it('decodes HTML entities to text, never to markup (§ 5)', async () => {
    setUp({ slug: 'html-decode' });
    fireEvent.change(field(/^HTML entities$/), {
      target: { value: '&lt;img src=x onerror=alert(1)&gt; &foo;' },
    });
    await waitFor(() => {
      expect(field(/^Text$/)).toHaveValue('<img src=x onerror=alert(1)> &foo;');
    });
    expect(document.querySelector('img')).toBeNull();
    expect(
      screen.getByText('Note: &foo; isn’t a known entity, kept as it is.'),
    ).toBeInTheDocument();
  });

  it('marks the invisible characters of a decoded text (§ 5)', async () => {
    setUp({ slug: 'base64-decode' });
    // "a", U+202E, "b"
    fireEvent.change(field(/^Base64$/), { target: { value: 'YeKArmI=' } });
    expect(
      await screen.findByText('Note: this text holds 1 invisible character.'),
    ).toBeInTheDocument();
    const output = screen.getByRole('textbox', { name: 'Text' });
    expect(within(output).getByTitle('Invisible character U+202E')).toBeInTheDocument();
    expect(output.textContent).toBe('a‮b');
  });

  it('has no direction for ROT13 (A3)', async () => {
    setUp({ slug: 'rot13' });
    expect(screen.queryByRole('radio', { name: 'Decode' })).toBeNull();
    await waitFor(() => {
      expect(field(/^ROT13$/)).toHaveValue('Pnsé peèzr à 2 € ✓');
    });
  });

  it('refuses a text file that is not UTF-8, and offers the File tab (E11)', async () => {
    const { user } = setUp();
    const file = new File([new Uint8Array([0x63, 0x61, 0x66, 0xe9])], 'cafe.txt');
    await user.upload(screen.getByLabelText('Open a text file'), file);
    expect(await screen.findByText('This file isn’t UTF-8 text.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open in the File tab' }));
    expect(await screen.findByText('cafe.txt')).toBeInTheDocument();
    await waitFor(() => {
      expect(field(/^Base64$/)).toHaveValue('Y2Fm6Q==');
    });
  });

  it('follows another alias of the page', async () => {
    const { session, view } = setUp();
    view.rerender(
      <StrictMode>
        <LocaleContext.Provider value="en">
          <Encoder alias={aliasFor('url-decoder')} session={session} />
        </LocaleContext.Provider>
      </StrictMode>,
    );
    await waitFor(() => {
      expect(field(/^Text$/)).toHaveValue('https://lyamml.fr/?q=café crème&page=2');
    });
  });

  it('loads the example again from the help', async () => {
    const { user, session } = setUp();
    act(() => {
      session.clear();
    });
    await user.click(screen.getByRole('button', { name: 'Try an example' }));
    expect(field(/^Text$/)).toHaveValue('Café crème à 2 € ✓');
  });

  it('puts the options in a modal drawer on a phone', async () => {
    narrowScreen();
    const { user } = setUp({ slug: 'hex-encoder' });
    const open = screen.getByRole('button', { name: 'Settings' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(open);
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    expect(within(dialog).getByRole('checkbox', { name: 'Uppercase' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });
});
