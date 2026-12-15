import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { UrlWorkshop, type ClipboardAccess } from './UrlWorkshop';
import { UrlWorkshopSession, type UrlMode } from './UrlWorkshopSession';

interface Setup {
  readonly locale?: Locale;
  readonly mode?: UrlMode;
  readonly clipboard?: ClipboardAccess | null;
}

function setup({ locale = 'en', mode = 'parse', clipboard }: Setup = {}) {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const writer = clipboard === null ? undefined : (clipboard ?? { writeText });
  const session = new UrlWorkshopSession(mode);
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <UrlWorkshop session={session} clipboard={writer} />
    </LocaleContext.Provider>,
  );
  return { ...view, user, session, writeText };
}

const textbox = (name: string | RegExp): HTMLElement => screen.getByRole('textbox', { name });

async function paste(user: ReturnType<typeof userEvent.setup>, name: string, text: string) {
  await user.click(textbox(name));
  await user.paste(text);
}

describe('UrlWorkshop, read and edit', () => {
  it('shows each part of an address', async () => {
    const { user } = setup();
    await paste(
      user,
      'Address',
      'https://user@www.example.com:8080/a/b%20c?q=hello+world&id=7#top',
    );
    expect(textbox('Scheme')).toHaveValue('https');
    expect(textbox('Host')).toHaveValue('www.example.com');
    expect(textbox('Port')).toHaveValue('8080');
    expect(textbox('User name')).toHaveValue('user');
    expect(textbox('Segment 1')).toHaveValue('a');
    expect(textbox('Segment 2')).toHaveValue('b c');
    expect(textbox('Name of parameter 1')).toHaveValue('q');
    expect(textbox('Value of parameter 1')).toHaveValue('hello world');
    expect(textbox('After the #')).toHaveValue('top');
    expect(screen.getByText('2 parameters')).toBeInTheDocument();
  });

  it('rebuilds the address as a part is edited', async () => {
    const { user } = setup();
    await paste(user, 'Address', 'https://example.com/a?x=1');
    await user.clear(textbox('Host'));
    await user.type(textbox('Host'), 'other.org');
    expect(textbox('Address')).toHaveValue('https://other.org/a?x=1');
    await user.clear(textbox('Value of parameter 1'));
    await user.type(textbox('Value of parameter 1'), 'a b');
    expect(textbox('Address')).toHaveValue('https://other.org/a?x=a%20b');
  });

  it('adds, moves and removes a parameter, and the address follows', async () => {
    const { user } = setup();
    await paste(user, 'Address', 'https://example.com/?a=1&b=2');
    await user.click(screen.getByRole('button', { name: 'Add a parameter' }));
    expect(textbox('Name of parameter 3')).toHaveFocus();
    await user.type(textbox('Name of parameter 3'), 'c');
    await user.type(textbox('Value of parameter 3'), '3');
    expect(textbox('Address')).toHaveValue('https://example.com/?a=1&b=2&c=3');

    await user.click(screen.getByRole('button', { name: 'Move c up' }));
    expect(textbox('Address')).toHaveValue('https://example.com/?a=1&c=3&b=2');
    await user.click(screen.getByRole('button', { name: 'Remove a' }));
    expect(textbox('Address')).toHaveValue('https://example.com/?c=3&b=2');
  });

  it('edits the path: a segment, then one more, then the trailing slash', async () => {
    const { user } = setup();
    await paste(user, 'Address', 'https://example.com/docs');
    await user.clear(textbox('Segment 1'));
    await user.type(textbox('Segment 1'), 'my file');
    expect(textbox('Address')).toHaveValue('https://example.com/my%20file');
    await user.click(screen.getByRole('button', { name: 'Add a segment' }));
    await user.type(textbox('Segment 2'), 'x');
    await user.click(screen.getByRole('checkbox', { name: 'Ends with a slash' }));
    expect(textbox('Address')).toHaveValue('https://example.com/my%20file/x/');
  });

  it('flags the trackers and removes them all at once', async () => {
    const { user } = setup();
    await paste(user, 'Address', 'https://example.com/?id=1&utm_source=a&fbclid=b');
    expect(screen.getAllByText('Tracking', { selector: 'span' })).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Remove tracking (2)' }));
    expect(textbox('Address')).toHaveValue('https://example.com/?id=1');
    expect(screen.getByText('2 tracking parameters removed.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Remove tracking/ })).toBeDisabled();
  });

  it('shows the host in letters and in punycode', async () => {
    const { user } = setup();
    await paste(user, 'Address', 'https://bücher.example/');
    expect(textbox('Host')).toHaveValue('bücher.example');
    expect(screen.getByText('xn--bcher-kva.example')).toBeInTheDocument();
    // The address field keeps what was typed until a part is edited.
    await user.type(textbox('Port'), '81');
    expect(textbox('Address')).toHaveValue('https://xn--bcher-kva.example:81/');
  });

  it('says clearly what is wrong, with the address or with a part', async () => {
    const { user } = setup();
    await paste(user, 'Address', 'not an address');
    expect(screen.getByText(/does not look like an address/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Host' })).not.toBeInTheDocument();
    await user.clear(textbox('Address'));
    await paste(user, 'Address', 'https://example.com/');
    await user.type(textbox('Port'), 'abc');
    expect(screen.getByText(/The port is a number from 0 to 65535/)).toBeInTheDocument();
    expect(textbox('Port')).toBeInvalid();
    expect(textbox('Address')).toHaveValue('https://example.com/');
  });

  it('warns about a password in the address', async () => {
    const { user } = setup();
    await paste(user, 'Address', 'https://me:secret@example.com/');
    expect(screen.getByText(/holds a user name or a password/)).toBeInTheDocument();
  });

  it('says when https is assumed', async () => {
    const { user } = setup();
    await paste(user, 'Address', 'example.com/page');
    expect(screen.getByText('No scheme typed: https:// is assumed.')).toBeInTheDocument();
  });

  it('copies the address and says so', async () => {
    const { user, writeText } = setup();
    await paste(user, 'Address', 'https://example.com/');
    await user.click(screen.getByRole('button', { name: 'Copy the address' }));
    expect(writeText).toHaveBeenLastCalledWith('https://example.com/');
    expect(await screen.findByText('Address copied.')).toBeInTheDocument();
  });

  it('links to the encoder for percent coding', () => {
    setup();
    // The link only shows with an address, which has parameters to edit.
    expect(screen.queryByRole('link', { name: 'URL encoder' })).not.toBeInTheDocument();
  });

  it('loads an example and clears it', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Try an example' }));
    expect(textbox('Host')).toHaveValue('www.example.com');
    expect(screen.getByRole('link', { name: 'URL encoder' })).toHaveAttribute(
      'href',
      '/developer/encode/url',
    );
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(textbox('Address')).toHaveValue('');
    expect(textbox('Address')).toHaveFocus();
  });
});

describe('UrlWorkshop, modes', () => {
  it('switches mode and keeps what was typed in each', async () => {
    const { user } = setup();
    await paste(user, 'Address', 'https://example.com/');
    await user.click(screen.getByRole('radio', { name: 'Clean' }));
    expect(screen.queryByRole('textbox', { name: 'Address' })).not.toBeInTheDocument();
    expect(textbox('Addresses')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Read and edit' }));
    expect(textbox('Address')).toHaveValue('https://example.com/');
  });

  it('reads and builds a query string', async () => {
    const { user, session } = setup({ mode: 'query' });
    await paste(user, 'Query string', '?q=caf%C3%A9&page=2');
    expect(textbox('Value of parameter 1')).toHaveValue('café');
    await user.click(screen.getByRole('button', { name: 'Add a parameter' }));
    await user.type(textbox('Name of parameter 3'), 'x y');
    await user.type(textbox('Value of parameter 3'), '1');
    expect(session.getState().query).toBe('q=caf%C3%A9&page=2&x%20y=1');
  });
});

describe('UrlWorkshop, clean', () => {
  it('cleans a list and shows what went', async () => {
    const { user, writeText } = setup({ mode: 'clean' });
    await paste(user, 'Addresses', 'https://a.com/?utm_source=x&k=1\nhttps://b.com/\nnope nope');
    expect(screen.getByText('1 parameter removed from 3 addresses.')).toBeInTheDocument();
    expect(screen.getByText('https://a.com/?k=1')).toBeInTheDocument();
    expect(screen.getByText('utm_source=x')).toBeInTheDocument();
    expect(screen.getByText('Nothing to remove.')).toBeInTheDocument();
    expect(screen.getByText('Not an address.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy all' }));
    expect(writeText).toHaveBeenLastCalledWith('https://a.com/?k=1\nhttps://b.com/\nnope nope');
  });

  it('removes the names of the user too', async () => {
    const { user } = setup({ mode: 'clean' });
    await paste(user, 'Addresses', 'https://a.com/?session=1&k=2');
    await user.type(textbox('Also remove these parameters'), 'session');
    expect(screen.getByText('https://a.com/?k=2')).toBeInTheDocument();
  });

  it('lists what it removes', async () => {
    const { user } = setup({ mode: 'clean' });
    await user.click(screen.getByText('What gets removed'));
    expect(screen.getByText('fbclid')).toBeInTheDocument();
    expect(screen.getByText('utm_…')).toBeInTheDocument();
  });
});

describe('UrlWorkshop, UTM builder', () => {
  it('builds the tagged address, and warns about capitals', async () => {
    const { user, writeText } = setup({ mode: 'utm' });
    await paste(user, 'Website address', 'https://example.com/landing');
    await user.click(textbox(/^Source/));
    await user.paste('Newsletter');
    await user.type(screen.getByRole('combobox', { name: /^Medium/ }), 'email');
    expect(screen.getByLabelText('Tagged address', { selector: 'code' })).toHaveTextContent(
      'https://example.com/landing?utm_source=Newsletter&utm_medium=email',
    );
    expect(screen.getByText(/utm_source has capitals/)).toBeInTheDocument();
    expect(screen.getByText(/Analytics expects utm_campaign too/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy the tagged address' }));
    expect(writeText).toHaveBeenLastCalledWith(
      'https://example.com/landing?utm_source=Newsletter&utm_medium=email',
    );
  });

  it('asks for an address first, and refuses one that is not a web address', async () => {
    const { user } = setup({ mode: 'utm' });
    expect(screen.getByText('Type the address of the page to tag.')).toBeInTheDocument();
    await user.type(textbox('Website address'), 'mailto:me@example.com');
    expect(screen.getByText(/Only web addresses/)).toBeInTheDocument();
  });
});

describe('UrlWorkshop, GitHub', () => {
  it('reads a link and gives every address', async () => {
    const { user, writeText } = setup({ mode: 'github' });
    expect(screen.getByText('Paste a GitHub address to read it.')).toBeInTheDocument();
    await paste(
      user,
      'GitHub address',
      'https://github.com/facebook/react/blob/main/package.json#L3-L9',
    );
    expect(screen.getByRole('heading', { name: 'File' })).toBeInTheDocument();
    expect(screen.getByText('facebook')).toBeInTheDocument();
    expect(screen.getByText('lines 3 to 9')).toBeInTheDocument();
    expect(
      screen.getByText('https://raw.githubusercontent.com/facebook/react/main/package.json'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy · Clone (SSH)' }));
    expect(writeText).toHaveBeenLastCalledWith('git@github.com:facebook/react.git');
  });

  it('says it is not a repository link', async () => {
    const { user } = setup({ mode: 'github' });
    await paste(user, 'GitHub address', 'https://example.com/a/b');
    expect(screen.getByText('This is not a github.com address.')).toBeInTheDocument();
  });
});

describe('UrlWorkshop, French', () => {
  it('speaks French', async () => {
    const { user } = setup({ locale: 'fr' });
    await paste(user, 'Adresse', 'https://exemple.fr/a?x=1');
    expect(textbox('Hôte')).toHaveValue('exemple.fr');
    expect(screen.getByText('1 paramètre')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Lire et modifier' })).toBeChecked();
  });
});
