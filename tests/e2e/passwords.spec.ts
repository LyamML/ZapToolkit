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

function valueOf(page: Page, name: string): Promise<string> {
  return page.getByRole('status', { name }).innerText();
}

test.use({ locale: 'en-US' });

test('draws a password on arrival, copies it, and keeps it nowhere', async ({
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
  await page.goto('/files-and-security/passwords');

  await expect(page.getByRole('heading', { name: 'Passwords' })).toBeVisible();
  const first = await valueOf(page, 'Password drawn');
  expect(first).toHaveLength(16);
  await expect(page.getByRole('meter', { name: 'Strength' })).toHaveAttribute(
    'aria-valuetext',
    'Very strong, 102 bits',
  );
  await expect(page).toHaveTitle(/Password/);
  expect(await page.title()).not.toContain(first);

  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate<string>('navigator.clipboard.readText()')).toBe(first);

  await page.getByRole('button', { name: 'New' }).click();
  const second = await valueOf(page, 'Password drawn');
  expect(second).not.toBe(first);
  await expect(page.getByText(first)).toHaveCount(0);

  const stored = await storedText(page);
  expect(stored).not.toContain(first);
  expect(stored).not.toContain(second);
  expect(page.url()).toMatch(/\/files-and-security\/passwords$/);
  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('Ctrl Enter draws again from anywhere on the page', async ({ page }) => {
  await page.goto('/files-and-security/passwords');
  const first = await valueOf(page, 'Password drawn');
  await page.getByRole('checkbox', { name: /^Digits/ }).focus();
  await page.keyboard.press('Control+Enter');
  await expect.poll(() => valueOf(page, 'Password drawn')).not.toBe(first);
  await expect(page.getByRole('checkbox', { name: /^Digits/ })).toBeChecked();
});

test('loads a word list only when a passphrase needs it, then works offline', async ({
  page,
  baseURL,
  context,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  const lists: string[] = [];
  page.on('request', (request) => {
    if (/en-eff|fr-zap/.test(request.url())) lists.push(request.url());
  });
  await page.goto('/files-and-security/passwords/passphrase');

  const phrase = await valueOf(page, 'Passphrase drawn');
  expect(phrase.split('-')).toHaveLength(7);
  await expect(page.getByRole('combobox', { name: 'Word language' })).toHaveValue('en');
  expect(lists.filter((url) => url.includes('en-eff'))).toHaveLength(1);
  expect(lists.filter((url) => url.includes('fr-zap'))).toHaveLength(0);

  // English first, whatever the language of the site; each name in its own language.
  await expect(page.getByRole('combobox', { name: 'Word language' }).locator('option')).toHaveText([
    'English',
    'Français',
  ]);
  await page.getByRole('combobox', { name: 'Word language' }).selectOption('fr');
  await expect(page.getByText('7,776 French words, 12.9 bits per word.')).toBeVisible();
  await expect.poll(() => lists.filter((url) => url.includes('fr-zap')).length).toBe(1);

  // Both lists are in memory: no more requests, even without a network.
  await context.setOffline(true);
  const requestsBefore = lists.length;
  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: 'New' }).click();
  }
  await page.getByRole('combobox', { name: 'Word language' }).selectOption('en');
  await expect.poll(() => valueOf(page, 'Passphrase drawn')).toMatch(/^[A-Za-z-]+$/);
  expect(lists).toHaveLength(requestsBefore);
  await context.setOffline(false);

  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('switching mode changes only the path of the address, in place', async ({ page }) => {
  await page.goto('/files-and-security/passwords');
  const modes = page.getByRole('group', { name: 'Type' });
  const entries = await page.evaluate<number>('history.length');

  await modes.locator('label', { hasText: 'PIN' }).click();
  await expect(page).toHaveURL(/\/files-and-security\/passwords\/pin$/);
  expect(await valueOf(page, 'PIN drawn')).toMatch(/^\d{6}$/);
  await expect(page.getByText('999,980 possible codes')).toBeVisible();

  await modes.locator('label', { hasText: 'Phrase' }).click();
  await expect(page).toHaveURL(/\/files-and-security\/passwords\/passphrase$/);
  expect(await page.evaluate<number>('history.length')).toBe(entries);
});

test('draws several values and copies them all', async ({
  page,
  baseURL,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Reading the clipboard back needs Chromium.');
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL });
  await page.goto('/files-and-security/passwords/pin');
  const count = page.getByRole('spinbutton', { name: 'How many' });
  await count.fill('5');
  await expect(page.getByRole('heading', { name: 'The next 4' })).toBeVisible();
  await page.getByRole('button', { name: 'Copy all (5)' }).click();
  const copied = await page.evaluate<string>('navigator.clipboard.readText()');
  // One per line; the system clipboard may turn the line ends into CRLF (Windows).
  const pins = copied.split(/\r?\n/);
  expect(pins).toHaveLength(5);
  for (const pin of pins) expect(pin).toMatch(/^\d{6}$/);
});

test.describe('in French', () => {
  test.use({ locale: 'fr-FR' });

  test('speaks French and draws French words by default', async ({ page }) => {
    await page.goto('/files-and-security/passwords/passphrase');
    await expect(page.getByRole('heading', { name: 'Mots de passe' })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Langue des mots' })).toHaveValue('fr');
    await expect(
      page.getByRole('combobox', { name: 'Langue des mots' }).locator('option'),
    ).toHaveText(['English', 'Français']);
    await expect(page.getByRole('status', { name: 'Phrase de passe tirée' })).toBeVisible();
  });
});

test.describe('on a 320 px phone, in French', () => {
  test.use({ locale: 'fr-FR', viewport: { width: 320, height: 640 } });

  test('keeps each separator on one line', async ({ page }) => {
    await page.goto('/files-and-security/passwords/passphrase');
    const group = page.getByRole('group', { name: 'Séparateur' });
    for (const name of ['Tiret', 'Point', 'Tiret bas', 'Espace']) {
      // One line of 13.5 px text is about 16 px high; two would be over 30.
      const box = await group.getByText(name, { exact: true }).boundingBox();
      expect(box?.height ?? 99, name).toBeLessThan(24);
    }
  });
});

test('puts New and Copy in a bar above the site’s bar on a phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Phone layout only');
  await page.goto('/files-and-security/passwords');
  const bar = page.locator('.pw-bottom');
  await expect(bar.getByRole('button', { name: 'Copy' })).toBeVisible();
  await expect(bar.getByRole('button', { name: 'New' })).toBeVisible();
  const nav = page.getByRole('navigation').last();
  const barBox = await bar.boundingBox();
  const navBox = await nav.boundingBox();
  expect(barBox).not.toBeNull();
  expect(navBox).not.toBeNull();
  if (barBox !== null && navBox !== null) {
    expect(Math.round(barBox.y + barBox.height)).toBeLessThanOrEqual(Math.round(navBox.y) + 1);
  }
  // Nothing wider than the screen.
  const overflow = await page.evaluate<number>(
    'document.documentElement.scrollWidth - document.documentElement.clientWidth',
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
