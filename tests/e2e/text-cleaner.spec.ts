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

const source = (page: Page) => page.getByRole('textbox', { name: 'Text to clean' });
const result = (page: Page) => page.getByRole('textbox', { name: 'Cleaned text' });

test.describe('in English', () => {
  test.use({ locale: 'en-US' });

  test('cleans a text as it is typed, and keeps it nowhere', async ({ page, baseURL }) => {
    const unexpected = watchNetwork(page, baseURL);
    const violations = watchPolicy(page);
    await page.goto('/text/cleaner');
    await expect(page.getByRole('heading', { name: 'Text cleaner', exact: true })).toBeVisible();

    await source(page).fill('Hello   big world.  \n\n\n\nBye  ');
    await expect(result(page)).toHaveValue('Hello big world.\n\nBye');
    const steps = page.getByRole('region', { name: 'What changed' });
    await expect(steps).toContainText('2 line ends trimmed');
    await expect(steps).toContainText('2 blank lines removed');
    await expect(page.getByRole('table')).toContainText('Before');

    expect(page.url()).not.toContain('Hello');
    const stored = await page.evaluate<string>(
      'JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie])',
    );
    expect(stored).not.toContain('Hello');
    expect(unexpected).toEqual([]);
    expect(violations).toEqual([]);
  });

  test('each alias starts with its own rule', async ({ page }) => {
    await page.goto('/text/remove-duplicate-lines');
    await expect(page.getByRole('checkbox', { name: /Remove duplicate lines/ })).toBeChecked();
    await source(page).fill('b\na\nb\nc\na');
    await expect(result(page)).toHaveValue('b\na\nc');

    await page.goto('/text/sort-lines');
    await expect(page.getByRole('radio', { name: 'Sort A to Z' })).toBeChecked();
    await source(page).fill('item 10\nitem 2\napple');
    await expect(result(page)).toHaveValue('apple\nitem 2\nitem 10');

    await page.goto('/text/reverse-lines');
    await source(page).fill('1\n2\n3');
    await expect(result(page)).toHaveValue('3\n2\n1');

    await page.goto('/text/line-numbers');
    await source(page).fill('a\nb');
    await expect(result(page)).toHaveValue('1. a\n2. b');
  });

  test('cleans a text copied from a PDF', async ({ page }) => {
    await page.goto('/text/clean-pdf-text');
    await source(page).fill(
      'The quick brown fox jumps over the la-\nzy dog and then\nruns away.\n\nNext paragraph.',
    );
    await expect(result(page)).toHaveValue(
      'The quick brown fox jumps over the lazy dog and then runs away.\n\nNext paragraph.',
    );
  });

  test('shuffles the lines, and again on request', async ({ page }) => {
    await page.goto('/text/shuffle-lines');
    const lines = Array.from({ length: 30 }, (_, index) => `line ${String(index)}`);
    await source(page).fill(lines.join('\n'));
    const first = await result(page).inputValue();
    expect(first.split('\n').sort()).toEqual([...lines].sort());
    await page.getByRole('button', { name: 'Shuffle again' }).click();
    await expect(result(page)).not.toHaveValue(first);
  });

  test('reads a text file and downloads the result', async ({ page }) => {
    await page.goto('/text/trim-whitespace');
    await page.getByLabel('Choose a text file').setInputFiles({
      name: 'note.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('  one  \n  two  '),
    });
    await expect(page.getByText('Text of note.txt')).toBeVisible();
    await expect(result(page)).toHaveValue('one\ntwo');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download .txt' }).click();
    expect((await download).suggestedFilename()).toBe('note-cleaned.txt');
  });

  test('stays responsive on a megabyte of text', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/text/cleaner');
    await expect(source(page)).toBeVisible();
    const paragraph = '  The quick  brown fox jumps over the lazy dog, again and again.   \n\n\n';
    const text = paragraph.repeat(Math.ceil(1_000_000 / paragraph.length));
    // Typing a megabyte key by key is not the point: the text arrives as a paste would bring it.
    await page.evaluate(`(() => {
      const area = document.querySelector('textarea');
      const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      set.call(area, ${JSON.stringify(text)});
      area.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    // The page keeps breathing while the worker cleans: the longest stall of its timer is measured.
    await page.evaluate(`
      window.__stall = 0;
      let last = performance.now();
      window.__timer = setInterval(() => {
        const now = performance.now();
        window.__stall = Math.max(window.__stall, now - last - 20);
        last = now;
      }, 20);
    `);
    await expect(page.getByRole('region', { name: 'What changed' })).toContainText(
      'line ends trimmed',
      { timeout: 60_000 },
    );
    await expect(page.locator('.clean-busy')).toHaveCount(0);
    const stall = await page.evaluate<number>('window.__stall');
    console.info(`1 MB: longest page stall ${stall.toFixed(0)} ms`);
    expect(stall).toBeLessThan(2000);
  });

  test('fits a phone of 320 px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/text/cleaner');
    await page.getByRole('button', { name: 'Example' }).click();
    await expect(page.getByRole('table')).toBeVisible();
    const width = await page.evaluate<number>('document.documentElement.scrollWidth');
    expect(width).toBeLessThanOrEqual(320);
  });
});

test.describe('in French', () => {
  test.use({ locale: 'fr-FR' });

  test('keeps the no-break spaces of French typography unless asked', async ({ page }) => {
    await page.goto('/text/cleaner');
    await expect(
      page.getByRole('heading', { name: 'Nettoyeur de texte', exact: true }),
    ).toBeVisible();
    await page
      .getByRole('checkbox', { name: 'Remplacer les espaces insécables par des espaces simples' })
      .check();
    const keep = page.getByRole('checkbox', { name: /garder l’espace insécable/ });
    await expect(keep).toBeChecked();
    await page.getByRole('textbox', { name: 'Texte à nettoyer' }).fill('Il dit : « oui » 5 000');
    await expect(page.getByRole('textbox', { name: 'Texte nettoyé' })).toHaveValue(
      'Il dit : « oui » 5 000',
    );
    await keep.uncheck();
    await expect(page.getByRole('textbox', { name: 'Texte nettoyé' })).toHaveValue(
      'Il dit : « oui » 5 000',
    );
  });
});
