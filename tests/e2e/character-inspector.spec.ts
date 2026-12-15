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

/** Pastes a text into the box as a user does: a filled box would lose the CR of its text. */
async function paste(page: Page, text: string): Promise<void> {
  await expect(page.getByRole('textbox', { name: 'Text' })).toBeVisible();
  // The page's own types are not those of the tests: the script is a string.
  await page.evaluate(
    `(() => {
      const data = new DataTransfer();
      data.setData('text/plain', ${JSON.stringify(text)});
      document
        .querySelector('textarea')
        .dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    })()`,
  );
}

/** Chooses a mode: its radio is hidden behind its label, and a phone's bar can cover it. */
async function chooseMode(page: Page, name: string): Promise<void> {
  await page.getByRole('radio', { name }).dispatchEvent('click');
}

test('shows the invisible characters, cleans them up, and keeps nothing', async ({
  page,
  baseURL,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/developer/characters/whitespace');
  await expect(
    page.getByRole('heading', { name: 'Character inspector', exact: true }),
  ).toBeVisible();

  const box = page.getByRole('textbox', { name: 'Text' });
  await box.fill('pay\u00a0now\u200b!\tok');
  const visible = page.getByLabel('The text, with its invisible characters shown');
  await expect(visible.getByText('NBSP')).toBeVisible();
  await expect(visible.getByText('ZWSP')).toBeVisible();
  await expect(visible.getByText('→')).toBeVisible();
  const kinds = page.getByRole('list', { name: 'Spaces, breaks and invisible characters' });
  await expect(kinds.getByText('No-break spaces')).toBeVisible();
  await expect(kinds.getByText('Zero-width spaces')).toBeVisible();

  await page.getByRole('button', { name: 'Remove invisible characters' }).click();
  await expect(box).toHaveValue('pay\u00a0now!\tok');
  await expect(page.getByText('1 invisible character removed.').first()).toBeVisible();
  await page.getByRole('button', { name: 'Replace special spaces' }).click();
  await expect(box).toHaveValue('pay now!\tok');

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(box).toHaveValue('pay\u00a0now!\tok');

  expect(page.url()).not.toContain('pay');
  const stored = await page.evaluate<string>(
    'JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie])',
  );
  expect(stored).not.toContain('pay');
  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('tells each character: code point, name, category and bytes', async ({ page }) => {
  await page.goto('/developer/characters');
  await expect(page.getByRole('radio', { name: 'Characters' })).toBeChecked();
  await page.getByRole('textbox', { name: 'Text' }).fill('é\u{1f600}');
  const table = page.getByRole('table', { name: 'The characters of the text, one per row' });
  await expect(table.getByText('U+00E9')).toBeVisible();
  await expect(table.getByText('LATIN SMALL LETTER E WITH ACUTE')).toBeVisible();
  await expect(table.getByText('C3 A9')).toBeVisible();
  await expect(table.getByText('U+1F600')).toBeVisible();
  await expect(table.getByText('GRINNING FACE')).toBeVisible();
  await expect(table.getByText('F0 9F 98 80')).toBeVisible();
  await expect(table.getByText('D83D DE00')).toBeVisible();
});

test('keeps the CR of a pasted text, and tells CR LF from LF', async ({ page }) => {
  await page.goto('/developer/characters/whitespace');
  // A text box turns CR LF into LF: the tool takes a paste with a CR in by hand.
  await paste(page, 'one\r\ntwo\nthree');
  const kinds = page.getByRole('list', { name: 'Spaces, breaks and invisible characters' });
  await expect(kinds.getByText('CR + LF pairs (Windows)')).toBeVisible();
  await expect(kinds.getByText('Line feeds (LF)')).toBeVisible();
  await page.getByRole('combobox', { name: 'Line ending' }).selectOption('lf');
  await page.getByRole('button', { name: 'Line endings' }).click();
  await expect(kinds.getByText('CR + LF pairs (Windows)')).toHaveCount(0);
});

test('warns of a Cyrillic letter inside a Latin word', async ({ page }) => {
  await page.goto('/developer/characters');
  await page.getByRole('textbox', { name: 'Text' }).fill('Log in to pаypal.com');
  await expect(page.getByText(/is Cyrillic and looks like the Latin “a”/)).toBeVisible();
  await expect(page.getByText('Looks like the Latin letter “a”')).toBeVisible();
});

test('reads a text of 1 MB without freezing the page', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/developer/characters/whitespace');
  const line = 'Le café à côté\u00a0! \u{1f600}\r\n';
  const text = line.repeat(Math.ceil(1_000_000 / line.length));
  await paste(page, text);

  // The page answers while the worker reads: a click goes through at once.
  await chooseMode(page, 'Characters');
  await expect(page.getByRole('radio', { name: 'Characters' })).toBeChecked();

  const figure = page
    .getByText('UTF-16 units', { exact: true })
    .locator('xpath=following-sibling::dd');
  await expect(figure).toHaveText(new Intl.NumberFormat('en-US').format(text.length), {
    timeout: 60_000,
  });
  const table = page.getByRole('table', { name: 'The characters of the text, one per row' });
  await expect(table.getByRole('row')).toHaveCount(101);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText(/^Characters 101 to 200 of /)).toBeVisible();
});

test('fits a phone of 320 px, the table too', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/developer/characters/whitespace');
  await page.getByRole('button', { name: 'Try an example' }).click();
  await expect(page.getByLabel('The text, with its invisible characters shown')).toBeVisible();
  let width = await page.evaluate<number>('document.documentElement.scrollWidth');
  expect(width).toBeLessThanOrEqual(320);
  await chooseMode(page, 'Characters');
  await expect(page.getByRole('table')).toBeVisible();
  width = await page.evaluate<number>('document.documentElement.scrollWidth');
  expect(width).toBeLessThanOrEqual(320);
});
