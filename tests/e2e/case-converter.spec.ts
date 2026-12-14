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

const value = (page: Page, name: string) => page.locator(`code[aria-label="${name}"]`);

test.use({ locale: 'en-US' });

test('shows a text in every case, and keeps it nowhere', async ({ page, baseURL }) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/developer/case');
  await expect(page.getByRole('heading', { name: 'Case converter', exact: true })).toBeVisible();

  await page.getByRole('textbox', { name: 'Text' }).fill('XMLHttpRequest secret42');
  await expect(value(page, 'camelCase')).toHaveText('xmlHttpRequestSecret42');
  await expect(value(page, 'snake_case')).toHaveText('xml_http_request_secret42');
  await expect(value(page, 'CONSTANT_CASE')).toHaveText('XML_HTTP_REQUEST_SECRET42');
  await expect(value(page, 'Title Case')).toHaveText('Xmlhttprequest Secret42');

  expect(page.url()).not.toContain('secret42');
  const stored = await page.evaluate<string>(
    'JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie])',
  );
  expect(stored).not.toContain('secret42');
  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('converts a list line by line and copies a case', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => undefined);
  await page.goto('/developer/case');
  await page.getByRole('textbox', { name: 'Text' }).fill('userName\nfirst_name');
  await page.getByRole('checkbox', { name: /One line at a time/ }).check();
  await expect(value(page, 'kebab-case')).toHaveText('user-name\nfirst-name');
  await page.getByRole('button', { name: 'Copy kebab-case' }).click();
  await expect(page.getByRole('button', { name: 'Copy kebab-case' })).toContainText('Copied');
});

test('opens an alias with its case in the light', async ({ page }) => {
  await page.goto('/developer/case/snake-case');
  const chosen = page.getByRole('button', { name: 'Highlight snake_case' });
  await expect(chosen).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Highlight dot.case' }).click();
  await expect(page).toHaveURL(/\/developer\/case\/dot-case$/);
  await expect(page.getByRole('button', { name: 'Highlight dot.case' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('keeps the small words of a French title in lower case', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'fr-FR' });
  const page = await context.newPage();
  await page.goto('/developer/case/title-case');
  await page
    .getByRole('textbox', { name: 'Texte' })
    .fill('le tour du monde en quatre-vingts jours');
  await expect(value(page, 'Title Case')).toHaveText('Le Tour du Monde en Quatre-Vingts Jours');
  await context.close();
});

test('fits a phone of 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/developer/case');
  await page
    .getByRole('textbox', { name: 'Text' })
    .fill('a-very-long-identifier-without-any-space-to-break-the-line-ConstantCaseOfAnything');
  await expect(value(page, 'camelCase')).toBeVisible();
  const width = await page.evaluate<number>('document.documentElement.scrollWidth');
  expect(width).toBeLessThanOrEqual(320);
});
