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

function shown(page: Page): Promise<string> {
  return page.getByRole('status', { name: 'ID drawn' }).innerText();
}

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test.use({ locale: 'en-US' });

test('draws a UUID on arrival, copies it, and sends nothing', async ({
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
  await page.goto('/developer/unique-ids');

  await expect(page.getByRole('heading', { name: 'Unique IDs' })).toBeVisible();
  const first = await shown(page);
  expect(first).toMatch(UUID_V4);
  await expect(page.getByText('122 random bits')).toBeVisible();

  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  if (browserName === 'chromium') {
    expect(await page.evaluate<string>('navigator.clipboard.readText()')).toBe(first);
  }

  await page.getByRole('button', { name: 'New' }).click();
  await expect.poll(() => shown(page)).not.toBe(first);

  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('each kind has its address, and the address follows the switch', async ({ page }) => {
  await page.goto('/developer/unique-ids/ulid');
  await expect(page.getByRole('radio', { name: 'ULID' })).toBeChecked();
  expect(await shown(page)).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
  await expect(page.getByText(/^Time inside: /)).toBeVisible();

  // « Nano ID » on a computer, « Nano » on a phone: the label holds both.
  await page
    .getByRole('group', { name: 'Kind of ID' })
    .locator('label', { hasText: 'Nano' })
    .click();
  await expect(page).toHaveURL(/\/developer\/unique-ids\/nanoid$/);
  expect(await shown(page)).toMatch(/^[\w-]{21}$/);

  await page.goBack();
  await expect(page).not.toHaveURL(/nanoid/);
});

test('draws a thousand UUID v7 that sort in the order made, and saves them', async ({ page }) => {
  await page.goto('/developer/unique-ids/uuid-v7');
  const count = page.getByRole('spinbutton', { name: 'How many' });
  await count.fill('1000');
  const list = page.getByRole('region', { name: 'The next 999' });
  await expect(list.getByRole('listitem')).toHaveCount(999);

  const ids = [await shown(page), ...(await list.locator('code').allInnerTexts())];
  expect(new Set(ids).size).toBe(1000);
  expect([...ids].sort()).toEqual(ids);

  const download = page.waitForEvent('download');
  await list.getByRole('button', { name: 'Save .txt' }).click();
  expect((await download).suggestedFilename()).toBe('unique-ids.txt');
});

test('fits a phone of 320 px, with New and Copy above the site bar', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/developer/unique-ids/nanoid');
  await expect(page.getByRole('heading', { name: 'Unique IDs' })).toBeVisible();
  const width = await page.evaluate<number>('document.documentElement.scrollWidth');
  expect(width).toBeLessThanOrEqual(320);
  await expect(page.getByRole('button', { name: 'New' })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Copy' })).toBeInViewport();
});
