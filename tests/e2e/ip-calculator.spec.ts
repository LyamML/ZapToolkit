import { expect, test, type Page } from '@playwright/test';

/** Fails the test if anything but a plain GET to the site itself leaves the page. */
function watchNetwork(page: Page, baseURL: string | undefined): string[] {
  const unexpected: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    const local =
      url.startsWith('blob:') ||
      url.startsWith('data:') ||
      (baseURL !== undefined && url.startsWith(baseURL));
    if (!local || request.method() !== 'GET') {
      unexpected.push(`${request.method()} ${url}`);
    }
  });
  return unexpected;
}

/** Collects the Content-Security-Policy violations reported by the browser. */
function watchPolicy(page: Page): string[] {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(message.text())) {
      violations.push(message.text());
    }
  });
  return violations;
}

/** The value next to a label in a list of results. */
function valueOf(page: Page, label: string) {
  return page
    .locator('.ipc-value-row', { has: page.locator('dt', { hasText: label }) })
    .locator('dd');
}

test.use({ locale: 'en-US' });

test('computes a subnet as it is typed, copies a value, and sends nothing', async ({
  page,
  baseURL,
  context,
  browserName,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL });
  }
  await page.goto('/developer/ip');
  await expect(page.getByRole('heading', { name: 'IP calculator' })).toBeVisible();
  await expect(valueOf(page, 'Broadcast')).toHaveText('192.168.1.255');

  const field = page.getByRole('textbox', { name: 'Address and prefix' });
  await field.fill('10.20.30.40 255.255.240.0');
  await expect(valueOf(page, 'Network').first()).toHaveText('10.20.16.0/20');
  await expect(valueOf(page, 'Usable hosts')).toHaveText('4,094');
  await expect(valueOf(page, 'Type')).toHaveText('Private · RFC 1918, 10.0.0.0/8');

  await page.getByRole('button', { name: 'Copy · Wildcard' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  if (browserName === 'chromium') {
    expect(await page.evaluate<string>('navigator.clipboard.readText()')).toBe('0.0.15.255');
  }

  await field.fill('10.20.30.40/40');
  await expect(field).toHaveAttribute('aria-invalid', 'true');

  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('each mode has its address, and the address follows the tabs', async ({ page }) => {
  await page.goto('/developer/ip/ipv6');
  await expect(page.getByRole('radio', { name: 'Subnet' })).toBeChecked();
  await expect(valueOf(page, 'Network').first()).toHaveText('2001:db8:abcd:12::/64');

  await page.getByRole('group', { name: 'What to do' }).getByText('Convert').click();
  await expect(page).toHaveURL(/\/developer\/ip\/converter$/);
  await page.getByRole('textbox', { name: 'Address, in any form' }).fill('0xC0A8010A');
  await expect(valueOf(page, 'IPv4').first()).toHaveText('192.168.1.10');
  await expect(valueOf(page, 'Reverse DNS')).toHaveText('10.1.168.192.in-addr.arpa');

  await page.goBack();
  await expect(page).not.toHaveURL(/converter/);
});

test('splits a network, lists the first 1,024 subnets and turns a range into CIDR', async ({
  page,
}) => {
  await page.goto('/developer/ip/split');
  await page.getByRole('textbox', { name: 'Network to split' }).fill('10.0.0.0/8');
  await page.getByText('Subnets of a prefix').click();
  await page.getByRole('spinbutton', { name: 'Prefix of each subnet' }).fill('24');
  await expect(page.getByText('The first 1,024 of 65,536 are listed.')).toBeVisible();
  await expect(page.locator('ol.ipc-list > li')).toHaveCount(1024);

  await page.goto('/developer/ip/range-to-cidr');
  await page.getByRole('textbox', { name: 'First address' }).fill('10.0.0.5');
  await page.getByRole('textbox', { name: 'Last address' }).fill('10.0.0.20');
  await expect(page.getByRole('heading', { name: '5 CIDR blocks' })).toBeVisible();
  await expect(page.locator('ol.ipc-list code')).toHaveText([
    '10.0.0.5/32',
    '10.0.0.6/31',
    '10.0.0.8/29',
    '10.0.0.16/30',
    '10.0.0.20/32',
  ]);
});

test('tells whether an address is in a network', async ({ page }) => {
  await page.goto('/developer/ip/contains');
  await page.getByRole('textbox', { name: 'Address' }).fill('100.64.1.1');
  await page.getByRole('textbox', { name: 'Network' }).fill('100.64.0.0/10');
  await expect(page.getByText('Yes: 100.64.1.1 is in 100.64.0.0/10.')).toBeVisible();
});

test('fits a phone of 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ['/developer/ip', '/developer/ip/ipv6', '/developer/ip/converter']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'IP calculator' })).toBeVisible();
    const width = await page.evaluate<number>('document.documentElement.scrollWidth');
    expect(width, path).toBeLessThanOrEqual(320);
  }
});
