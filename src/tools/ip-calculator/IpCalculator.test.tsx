import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { ipCalculator } from './definition';
import { IpCalculator } from './IpCalculator';
import { IpSession, type IpPreset } from './IpSession';

function aliasFor(preset: IpPreset) {
  const alias = ipCalculator.aliases.find((candidate) => candidate.preset === preset);
  if (alias === undefined) throw new Error(`No alias for ${preset}`);
  return alias;
}

function setup(preset: IpPreset = 'subnet', locale: Locale = 'en') {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const session = new IpSession(preset);
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <IpCalculator alias={aliasFor(preset)} session={session} clipboard={{ writeText }} />
    </LocaleContext.Provider>,
  );
  return { ...view, user, session, writeText };
}

/** The value next to a label in a list of results. */
function valueOf(label: string): string {
  const term = screen.getByText(label, { selector: 'dt' });
  return term.nextElementSibling?.textContent ?? '';
}

/** The networks listed by the split or the range. */
function listed(): HTMLElement[] {
  const list = document.querySelector<HTMLElement>('ol.ipc-list');
  return list === null ? [] : within(list).getAllByRole('listitem');
}

function live(): HTMLElement {
  const region = screen
    .getAllByRole('status')
    .find((candidate) => candidate.classList.contains('visually-hidden'));
  if (region === undefined) throw new Error('no live region');
  return region;
}

describe('IpCalculator', () => {
  it('shows the subnet of the example on arrival', () => {
    setup();
    expect(screen.getByRole('radio', { name: 'Subnet' })).toBeChecked();
    expect(valueOf('Network')).toBe('192.168.1.0/24');
    expect(valueOf('Broadcast')).toBe('192.168.1.255');
    expect(valueOf('Usable hosts')).toBe('254');
    expect(valueOf('Type')).toBe('Private · RFC 1918, 192.168.0.0/16');
    expect(screen.getByText('192.168.1.10 is a host of 192.168.1.0/24.')).toBeInTheDocument();
  });

  it('computes as you type, says what is wrong, and moves the prefix with the slider', async () => {
    const { user } = setup();
    const field = screen.getByRole('textbox', { name: 'Address and prefix' });
    await user.clear(field);
    await user.type(field, '10.0.0.1/33');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(/The prefix goes from \/0 to \/32/u)).toBeInTheDocument();
    await user.clear(field);
    await user.type(field, '10.0.0.1/31');
    expect(valueOf('Usable hosts')).toBe('2');
    expect(screen.getByText(/No broadcast on a \/31/u)).toBeInTheDocument();
    const slider = screen.getByRole('slider', { name: 'Prefix length' });
    fireEvent.change(slider, { target: { value: '30' } });
    expect(field).toHaveValue('10.0.0.1/30');
  });

  it('shows the bits of the address and the mask', () => {
    setup();
    const binary = screen.getByRole('region', { name: 'In binary' });
    expect(within(binary).getByText('Network: 24 bits')).toBeInTheDocument();
    expect(binary.querySelector('.ipc-bits')?.textContent).toBe(
      '11000000.10101000.00000001.00001010',
    );
  });

  it('copies a value and says so', async () => {
    const { user, writeText } = setup();
    await user.click(screen.getByRole('button', { name: 'Copy · Mask' }));
    expect(writeText).toHaveBeenCalledWith('255.255.255.0');
    expect(live()).toHaveTextContent('Mask copied.');
    expect(screen.getAllByRole('button', { name: 'Copied' })).toHaveLength(1);
  });

  it('opens IPv6 on the IPv6 page', () => {
    setup('ipv6');
    expect(valueOf('Network')).toBe('2001:db8:abcd:12::/64');
    expect(valueOf('Addresses')).toBe('18,446,744,073,709,551,616 (2⁶⁴)');
    expect(screen.queryByText('Broadcast', { selector: 'dt' })).toBeNull();
  });

  it('splits a network and copies all the subnets', async () => {
    const { user, writeText } = setup();
    await user.click(screen.getByRole('radio', { name: 'Split' }));
    expect(
      screen.getByRole('heading', { name: '4 subnets of /26, 64 addresses each' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Subnets of a prefix' }));
    const prefix = screen.getByRole('spinbutton', { name: 'Prefix of each subnet' });
    await user.clear(prefix);
    await user.type(prefix, '28');
    expect(listed()).toHaveLength(16);
    await user.click(screen.getByRole('button', { name: 'Copy all' }));
    expect(writeText.mock.calls[0]?.[0].split('\n')).toHaveLength(16);
    expect(live()).toHaveTextContent('All copied, one per line.');
  });

  it('says how many subnets it lists when there are too many', async () => {
    const { session } = setup('split');
    session.setSplitInput('10.0.0.0/8');
    session.setSplitBy('prefix');
    session.setSplitPrefix(24);
    expect(await screen.findByText('The first 1,024 of 65,536 are listed.')).toBeInTheDocument();
    expect(listed()).toHaveLength(1024);
  });

  it('turns a range into CIDR blocks', async () => {
    const { user } = setup('range');
    expect(screen.getByRole('heading', { name: '4 CIDR blocks' })).toBeInTheDocument();
    const end = screen.getByRole('textbox', { name: 'Last address' });
    await user.clear(end);
    await user.type(end, '192.168.1.1');
    expect(screen.getByText('The first address comes after the last one.')).toBeInTheDocument();
  });

  it('converts an address into every form', async () => {
    const { user } = setup('convert');
    expect(valueOf('Decimal')).toBe('3232235786');
    expect(valueOf('Reverse DNS')).toBe('10.1.168.192.in-addr.arpa');
    expect(valueOf('IPv4-mapped IPv6')).toBe('::ffff:192.168.1.10');
    const field = screen.getByRole('textbox', { name: 'Address, in any form' });
    await user.clear(field);
    await user.type(field, '::ffff:10.0.0.1');
    expect(valueOf('IPv4 inside')).toBe('10.0.0.1');
    expect(valueOf('IPv6, in full')).toBe('0000:0000:0000:0000:0000:ffff:0a00:0001');
  });

  it('tells whether an address is in a network', async () => {
    const { user } = setup('contains');
    expect(screen.getByText('Yes: 192.168.1.10 is in 192.168.0.0/16.')).toBeInTheDocument();
    const network = screen.getByRole('textbox', { name: 'Network' });
    await user.clear(network);
    await user.type(network, '2001:db8::/32');
    expect(screen.getByText('No: 192.168.1.10 is not in 2001:db8::/32.')).toBeInTheDocument();
    expect(screen.getByText(/never inside an IPv6 network/u)).toBeInTheDocument();
  });

  it('speaks French', () => {
    setup('subnet', 'fr');
    expect(screen.getByRole('radio', { name: 'Sous-réseau' })).toBeChecked();
    expect(valueOf('Hôtes utilisables')).toBe('254');
    expect(valueOf('Type')).toBe('Privée · RFC 1918, 192.168.0.0/16');
  });
});
