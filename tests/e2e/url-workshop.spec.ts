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

/** Everything the page keeps in the browser, as one string. */
function storedText(page: Page): Promise<string> {
  return page.evaluate<string>(
    'JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie])',
  );
}

test.use({ locale: 'en-US' });

test('reads an address, edits it live, and keeps it nowhere', async ({ page, baseURL }) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/developer/url');
  await expect(page.getByRole('heading', { name: 'URL workshop', exact: true })).toBeVisible();

  const address = page.getByRole('textbox', { name: 'Address', exact: true });
  await address.fill(
    'https://user:s3cret-token@bücher.example:8080/docs/my%20file?q=caf%C3%A9&utm_source=news#top',
  );
  await expect(page.getByRole('textbox', { name: 'Host' })).toHaveValue('bücher.example');
  await expect(page.getByText('xn--bcher-kva.example')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Segment 2' })).toHaveValue('my file');
  await expect(page.getByRole('textbox', { name: 'Value of parameter 1' })).toHaveValue('café');

  // Editing a part rebuilds the address, and removing the trackers takes them out of it.
  await page.getByRole('textbox', { name: 'Port' }).fill('9000');
  await expect(address).toHaveValue(/xn--bcher-kva\.example:9000\/docs\/my%20file/);
  await page.getByRole('button', { name: /^Remove tracking/ }).click();
  await expect(address).not.toHaveValue(/utm_source/);
  await expect(address).toHaveValue(/\?q=caf%C3%A9#top$/);

  // An invalid part is said, not hidden.
  await page.getByRole('textbox', { name: 'Port' }).fill('99999');
  await expect(page.getByText(/port is a number from 0 to 65535/)).toBeVisible();

  expect(page.url()).not.toContain('s3cret');
  expect(await storedText(page)).not.toContain('s3cret');
  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('cleans a list of addresses and shows what goes', async ({ page }) => {
  await page.goto('/developer/url/clean');
  await page
    .getByRole('textbox', { name: 'Addresses' })
    .fill(
      ['https://a.example/p?id=1&utm_source=x&fbclid=y', 'https://b.example/', 'oops oops'].join(
        '\n',
      ),
    );
  await expect(page.getByText('2 parameters removed from 3 addresses.')).toBeVisible();
  await expect(page.getByText('https://a.example/p?id=1', { exact: true })).toBeVisible();
  await expect(page.getByText('fbclid=y', { exact: true })).toBeVisible();
  await expect(page.getByText('Not an address.')).toBeVisible();
});

test('builds a UTM link', async ({ page }) => {
  await page.goto('/developer/url/utm');
  await page.getByRole('textbox', { name: 'Website address' }).fill('https://example.com/sale');
  await page.getByRole('textbox', { name: /^Source/ }).fill('newsletter');
  await page.getByRole('combobox', { name: /^Medium/ }).fill('email');
  await page.getByRole('textbox', { name: /^Campaign/ }).fill('spring');
  await expect(page.locator('code[aria-label="Tagged address"]')).toHaveText(
    'https://example.com/sale?utm_source=newsletter&utm_medium=email&utm_campaign=spring',
  );
});

test('reads a GitHub link', async ({ page }) => {
  await page.goto('/developer/url/github');
  await page
    .getByRole('textbox', { name: 'GitHub address' })
    .fill('https://github.com/facebook/react/blob/main/package.json#L3');
  await expect(
    page.getByText('https://raw.githubusercontent.com/facebook/react/main/package.json'),
  ).toBeVisible();
  await expect(page.getByText('git@github.com:facebook/react.git')).toBeVisible();
});

test('switches mode and changes the address of the page, not its content', async ({ page }) => {
  await page.goto('/developer/url');
  await page
    .getByRole('textbox', { name: 'Address', exact: true })
    .fill('https://example.com/x?a=1');
  await page.locator('label', { hasText: 'Query string' }).click();
  await expect(page).toHaveURL(/\/developer\/url\/query-string$/);
  await page.locator('label', { hasText: 'Read and edit' }).click();
  await expect(page.getByRole('textbox', { name: 'Address', exact: true })).toHaveValue(
    'https://example.com/x?a=1',
  );
  expect(page.url()).not.toContain('example');
});

test('fits a phone of 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/developer/url');
  await page.getByRole('button', { name: 'Try an example' }).click();
  await expect(page.getByRole('textbox', { name: 'Host' })).toBeVisible();
  for (const path of [
    '/developer/url',
    '/developer/url/clean',
    '/developer/url/utm',
    '/developer/url/github',
  ]) {
    await page.goto(path);
    await page.getByRole('button', { name: 'Try an example' }).click();
    const width = await page.evaluate<number>('document.documentElement.scrollWidth');
    expect(width, path).toBeLessThanOrEqual(320);
  }
});
