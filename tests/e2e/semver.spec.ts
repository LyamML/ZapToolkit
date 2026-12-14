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

test('sorts a list of versions, pre-releases included, and keeps it nowhere', async ({
  page,
  baseURL,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/developer/semver');
  await expect(page.getByRole('heading', { name: 'Semantic versions', exact: true })).toBeVisible();

  await page.getByRole('textbox', { name: 'Versions' }).fill('1.10.0\n1.2.0\n1.0.0-rc.1\n1.0.0');
  await expect(page.getByText('4 versions, the newest is 1.10.0.')).toBeVisible();
  const rows = page.getByRole('list', { name: 'Sorted' }).getByRole('listitem');
  await expect(rows.locator('code')).toHaveText(['1.0.0-rc.1', '1.0.0', '1.2.0', '1.10.0']);

  expect(page.url()).not.toContain('1.10');
  const stored = await page.evaluate<string>(
    'JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie])',
  );
  expect(stored).not.toContain('1.10');
  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('reads and bumps a version, and explains a wrong one', async ({ page }) => {
  await page.goto('/developer/semver/parse');
  const field = page.getByRole('textbox', { name: 'Version' });
  await field.fill('1.4.2-beta.3+build.7');
  await expect(
    page.getByLabel('Major', { exact: true }).filter({ hasText: '2.0.0' }),
  ).toBeVisible();
  await expect(
    page.getByLabel('Pre-release', { exact: true }).filter({ hasText: '1.4.2-beta.4' }),
  ).toBeVisible();

  await field.fill('1.02.3');
  await expect(page.getByRole('alert')).toContainText('starts with a 0');
});

test('tests an npm range against a list of versions', async ({ page }) => {
  await page.goto('/developer/semver/range');
  await page.getByRole('textbox', { name: 'Range' }).fill('^1.2.3');
  await expect(page.getByText('Versions at least 1.2.3 and below 2.0.0.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Versions to test' }).fill('1.2.2\n1.9.9\n2.0.0');
  await expect(page.getByText(/The highest allowed is 1\.9\.9\./)).toBeVisible();

  // The mode names the address, and the other pages are reached from it.
  await page.locator('label', { hasText: /^Compare$/ }).click();
  await expect(page).toHaveURL(/\/developer\/semver$/);
});

test('fits a phone of 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/developer/semver/range');
  await page.getByRole('textbox', { name: 'Range' }).fill('^1.2.3 || >=2.0.0-beta.1 <2.5.0');
  await page.getByRole('textbox', { name: 'Versions to test' }).fill('1.2.3\n1.9.9\n2.3.0');
  await expect(page.getByText(/The highest allowed is 2\.3\.0\./)).toBeVisible();
  const width = await page.evaluate<number>('document.documentElement.scrollWidth');
  expect(width).toBeLessThanOrEqual(320);
});
