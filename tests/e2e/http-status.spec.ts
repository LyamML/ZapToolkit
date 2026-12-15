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

test.use({ locale: 'en-US' });

test('finds a code by words, opens it and compares it with its neighbour', async ({
  page,
  baseURL,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/developer/http-status');
  await expect(page.getByRole('heading', { name: 'HTTP status codes', exact: true })).toBeVisible();

  await page.getByRole('searchbox', { name: 'Search' }).fill('rate limit');
  await expect(page.getByRole('button', { name: /^429\s*Too Many Requests/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^404\s*Not Found/ })).toHaveCount(0);

  await page.getByRole('button', { name: /^429\s*Too Many Requests/ }).click();
  await expect(page).toHaveURL(/\/developer\/http-status\/429$/);
  const detail = page.getByRole('region', { name: /429\s*Too Many Requests/ });
  await expect(detail.getByText('RFC 6585 §4')).toBeVisible();
  await detail.getByRole('button', { name: '503 Service Unavailable' }).click();
  await expect(page).toHaveURL(/\/developer\/http-status\/503$/);
  await expect(page.getByRole('region', { name: /503\s*Service Unavailable/ })).toBeVisible();

  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('filters by class', async ({ page }) => {
  await page.goto('/developer/http-status');
  await page.getByRole('group', { name: 'Class' }).getByRole('button', { name: /^3xx/ }).click();
  await expect(page.getByRole('button', { name: /^308\s*Permanent Redirect/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^404/ })).toHaveCount(0);
});

test('opens the code of its own address, and follows Back', async ({ page }) => {
  await page.goto('/developer/http-status/404');
  await expect(page.getByRole('region', { name: /404\s*Not Found/ })).toBeVisible();
  await expect(page).toHaveTitle(/HTTP status codes/);

  await page.goto('/developer/http-status/418');
  await expect(page.getByText('Unofficial, from RFC 2324')).toBeVisible();

  await page.goBack();
  await expect(page.getByRole('region', { name: /404\s*Not Found/ })).toBeVisible();
});

test('says so for a code that does not exist', async ({ page }) => {
  await page.goto('/developer/http-status/999');
  await expect(page.getByText('There is no code 999 in this reference.')).toBeVisible();
});

test('copies a code and its phrase', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'clipboard permissions are set for Chromium');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/developer/http-status/404');
  await page.getByRole('region', { name: /404/ }).getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByText('404 Not Found copied.')).toBeAttached();
  expect(await page.evaluate<string>('navigator.clipboard.readText()')).toBe('404 Not Found');
});

test.describe('in French', () => {
  test.use({ locale: 'fr-FR' });

  test('finds a code by French words', async ({ page }) => {
    await page.goto('/developer/http-status');
    await page.getByRole('searchbox', { name: 'Rechercher' }).fill('redirection permanente');
    await expect(page.getByRole('button', { name: /^301\s*Moved Permanently/ })).toBeVisible();
  });
});

test('fits a phone of 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/developer/http-status/404');
  await expect(page.getByRole('region', { name: /404\s*Not Found/ })).toBeVisible();
  const width = await page.evaluate<number>('document.documentElement.scrollWidth');
  expect(width).toBeLessThanOrEqual(320);
});
