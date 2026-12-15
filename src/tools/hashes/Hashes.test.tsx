import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { Hasher } from '../../engines/hash/Hashes';
import { Hashes, type ClipboardAccess } from './Hashes';
import { HashesSession } from './HashesSession';

const SHA256_ABC = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
const MD5_ABC = '900150983cd24fb0d6963f7d28e17f72';

interface Setup {
  readonly locale?: Locale;
  readonly mode?: 'text' | 'file';
  readonly clipboard?: ClipboardAccess | null;
}

function setup({ locale = 'en', mode = 'text', clipboard }: Setup = {}) {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const writer = clipboard === null ? undefined : (clipboard ?? { writeText });
  const session = new HashesSession({ hasher: new Hasher(globalThis.crypto.subtle) }, mode);
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <Hashes session={session} clipboard={writer} />
    </LocaleContext.Provider>,
  );
  return { ...view, user, session, writeText };
}

const value = (name: string): HTMLElement => screen.getByLabelText(name, { selector: 'code' });

describe('Hashes', () => {
  it('shows every hash of a text as it is typed', async () => {
    const { user } = setup();
    expect(screen.queryByRole('region', { name: 'Hashes' })).not.toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Text' }), 'abc');
    expect(await screen.findByText(SHA256_ABC)).toBeInTheDocument();
    expect(value('MD5')).toHaveTextContent(MD5_ABC);
    expect(value('CRC-32')).toHaveTextContent('352441c2');
    expect(screen.getByText('3 bytes in UTF-8')).toBeInTheDocument();
    // MD5, SHA-1 and CRC-32 are flagged; the SHA-2 family is not.
    expect(screen.getAllByText('Not for security')).toHaveLength(3);
  });

  it('writes the hashes in upper-case hex or Base64', async () => {
    const { user } = setup();
    await user.type(screen.getByRole('textbox', { name: 'Text' }), 'abc');
    await screen.findByText(SHA256_ABC);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Written as' }), 'HEX');
    expect(value('MD5')).toHaveTextContent(MD5_ABC.toUpperCase());
    await user.selectOptions(screen.getByRole('combobox', { name: 'Written as' }), 'Base64');
    expect(value('SHA-256')).toHaveTextContent('ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=');
  });

  it('turns the hashes into HMACs with a key, without CRC-32', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('textbox', { name: 'Text' }));
    await user.paste('what do ya want for nothing?');
    await user.type(screen.getByRole('textbox', { name: 'HMAC key' }), 'Jefe');
    expect(await screen.findByText('750c783e6ab0b503eaa86e310a5db738')).toBeInTheDocument();
    expect(screen.getByText('HMAC-SHA-256')).toBeInTheDocument();
    expect(screen.queryByText('CRC-32')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /SRI/ })).not.toBeInTheDocument();
  });

  it('compares with the expected hash, in any of the ways sites write it', async () => {
    const { user } = setup();
    await user.type(screen.getByRole('textbox', { name: 'Text' }), 'abc');
    await screen.findByText(SHA256_ABC);
    const expected = screen.getByRole('textbox', { name: 'Compare with' });
    await user.click(expected);
    await user.paste(`${SHA256_ABC.toUpperCase()}  abc.txt`);
    expect(screen.getByText(/^Same as the SHA-256/)).toBeInTheDocument();
    expect(value('SHA-256').closest('li')).toHaveClass('is-match');

    await user.clear(expected);
    await user.click(expected);
    await user.paste('0'.repeat(64));
    expect(screen.getByText(/By its size, it is a SHA-256\./)).toBeInTheDocument();

    await user.clear(expected);
    await user.type(expected, 'hello');
    expect(screen.getByText(/^Not a hash/)).toBeInTheDocument();
  });

  it('copies a hash, and the SRI value of a SHA-2, and says so', async () => {
    const { user, writeText } = setup();
    await user.type(screen.getByRole('textbox', { name: 'Text' }), 'abc');
    await screen.findByText(SHA256_ABC);
    await user.click(screen.getByRole('button', { name: 'Copy · SHA-256' }));
    expect(writeText).toHaveBeenLastCalledWith(SHA256_ABC);
    expect(screen.getByRole('button', { name: 'Copied · SHA-256' })).toBeInTheDocument();
    expect(screen.getByText('SHA-256 copied.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy · SRI SHA-384' }));
    expect(writeText).toHaveBeenLastCalledWith(expect.stringMatching(/^sha384-/));
  });

  it('hashes a chosen file, and gives the way to another', async () => {
    const { user } = setup({ mode: 'file' });
    await user.upload(screen.getByLabelText('Choose a file'), new File(['abc'], 'abc.txt'));
    expect(await screen.findByText(SHA256_ABC)).toBeInTheDocument();
    expect(screen.getByText('abc.txt')).toBeInTheDocument();
    await user.upload(screen.getByLabelText('Another file'), new File(['abcd'], 'abcd.txt'));
    await waitFor(() => {
      expect(screen.queryByText(SHA256_ABC)).not.toBeInTheDocument();
    });
    expect(screen.getByText('abcd.txt')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByLabelText('Choose a file')).toBeInTheDocument();
  });

  it('switches between a text and a file, and the address follows', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('radio', { name: 'A file' }));
    expect(window.location.pathname).toBe('/developer/hashes/file');
    expect(screen.getByText(/Drop a file here/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'A text' }));
    expect(window.location.pathname).toBe('/developer/hashes');
  });

  it('says when this browser cannot compute SHA', async () => {
    const session = new HashesSession({ hasher: new Hasher(undefined) }, 'text');
    const user = userEvent.setup();
    render(
      <LocaleContext.Provider value="en">
        <Hashes session={session} clipboard={undefined} />
      </LocaleContext.Provider>,
    );
    await user.type(screen.getByRole('textbox', { name: 'Text' }), 'a');
    expect(await screen.findByRole('alert')).toHaveTextContent(/does not compute SHA/);
  });

  it('speaks French', async () => {
    const { user } = setup({ locale: 'fr' });
    await user.type(screen.getByRole('textbox', { name: 'Texte' }), 'abc');
    const results = await screen.findByRole('region', { name: 'Empreintes' });
    expect(within(results).getAllByText('Pas pour la sécurité')).toHaveLength(3);
    expect(screen.getByText(/^3\soctets en UTF-8$/u)).toBeInTheDocument();
  });
});
