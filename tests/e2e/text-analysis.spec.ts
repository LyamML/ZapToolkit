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

/** The text of a count: its `<dd>` next to the `<dt>` of that name. */
function figure(page: Page, name: string) {
  return page
    .locator('.textan-figures div', { has: page.getByText(name, { exact: true }) })
    .locator('dd');
}

test.use({ locale: 'en-US' });

test('counts a text as it is typed, and keeps it nowhere', async ({ page, baseURL }) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/text/analysis');
  await expect(page.getByRole('heading', { name: 'Text analysis', exact: true })).toBeVisible();

  await page.getByRole('textbox', { name: 'Text' }).fill('Hello big world.\n\nThe the end!');
  await expect(figure(page, 'Words')).toHaveText('6');
  await expect(figure(page, 'Sentences')).toHaveText('2');
  await expect(figure(page, 'Paragraphs')).toHaveText('2');
  await expect(figure(page, 'Lines')).toHaveText('3');
  await expect(page.getByTestId('duplicates-total')).toHaveText('1 found');

  expect(page.url()).not.toContain('Hello');
  const stored = await page.evaluate<string>(
    'JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie])',
  );
  expect(stored).not.toContain('Hello');
  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('each alias opens on its own focus', async ({ page }) => {
  await page.goto('/text/reading-time');
  await expect(page.getByRole('heading', { level: 2 }).nth(1)).toHaveText(
    'Reading and speaking time',
  );
  await page.goto('/text/duplicate-words');
  await expect(page.getByRole('heading', { level: 2 }).nth(1)).toHaveText('Duplicated words');
  await page.goto('/text/character-counter');
  await expect(page.getByRole('heading', { level: 2 }).nth(1)).toHaveText('Limit check');
});

test('checks a limit with the bar', async ({ page }) => {
  await page.goto('/text/character-counter');
  await page.getByRole('textbox', { name: 'Text' }).fill('a'.repeat(300));
  await expect(page.getByTestId('limit-text')).toHaveText('300 of 280 characters, 20 too many');
  await page.getByRole('radio', { name: 'Your own' }).check();
  await page.getByRole('spinbutton', { name: 'Number of characters' }).fill('500');
  await expect(page.getByTestId('limit-text')).toHaveText('300 of 500 characters, 200 left');
});

test('reads a text file chosen from the computer', async ({ page }) => {
  await page.goto('/text/word-counter');
  await page.getByLabel('Choose a text file').setInputFiles({
    name: 'note.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('one two three four'),
  });
  await expect(figure(page, 'Words')).toHaveText('4');
  await expect(page.getByText('Text of note.txt')).toBeVisible();
});

test('stays responsive on a megabyte of text', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/text/analysis');
  await expect(page.getByRole('textbox', { name: 'Text' })).toBeVisible();
  const paragraph =
    'The quick brown fox jumps over the lazy dog, again and again, with every word in place.\n\n';
  const text = paragraph.repeat(Math.ceil(1_000_000 / paragraph.length));
  // Typing a megabyte key by key is not the point: the text arrives as a paste would bring it.
  await page.evaluate(`(() => {
    const area = document.querySelector('textarea');
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    set.call(area, ${JSON.stringify(text)});
    area.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  // The page keeps breathing while the worker reads: the longest stall of its timer is measured.
  await page.evaluate(`
    window.__stall = 0;
    let last = performance.now();
    window.__timer = setInterval(() => {
      const now = performance.now();
      window.__stall = Math.max(window.__stall, now - last - 20);
      last = now;
    }, 20);
  `);
  await expect(figure(page, 'Words')).not.toHaveText('0', { timeout: 60_000 });
  await expect(page.locator('.textan-busy')).toHaveCount(0);
  const stall = await page.evaluate<number>('window.__stall');
  console.info(`1 MB: longest page stall ${stall.toFixed(0)} ms`);
  expect(stall).toBeLessThan(2000);
});

test('fits a phone of 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/text/analysis');
  await page.getByRole('button', { name: 'Example' }).click();
  await expect(figure(page, 'Words')).not.toHaveText('0');
  const width = await page.evaluate<number>('document.documentElement.scrollWidth');
  expect(width).toBeLessThanOrEqual(320);
});
