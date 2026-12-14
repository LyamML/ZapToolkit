import { expect, test, type Locator, type Page } from '@playwright/test';

/** Every request that leaves the site, or that is not a plain GET. */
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

function watchPolicy(page: Page): string[] {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(message.text())) {
      violations.push(message.text());
    }
  });
  page.on('pageerror', (error) => {
    violations.push(error.message);
  });
  return violations;
}

function results(page: Page) {
  return page.locator('dl.dates-list');
}

function row(page: Page, label: string | RegExp) {
  return results(page)
    .locator('.dates-item')
    .filter({ has: page.locator('dt', { hasText: label }) });
}

/** The right edge of an element on the page. */
async function rightEdge(locator: Locator): Promise<number> {
  const box = await locator.boundingBox();
  if (box === null) throw new Error('Not on the page');
  return box.x + box.width;
}

/** The text of an element is not cut: it needs no more room than its box. */
function fitsItsBox(element: unknown): boolean {
  const box = element as { scrollWidth: number; clientWidth: number };
  return box.scrollWidth <= box.clientWidth;
}

test.describe('in English, in Paris', () => {
  test.use({ locale: 'en-GB', timezoneId: 'Europe/Paris' });

  test('opens on now, converts a pasted timestamp, sends nothing and breaks no policy (nominal)', async ({
    page,
    baseURL,
  }) => {
    const unexpected = watchNetwork(page, baseURL);
    const violations = watchPolicy(page);
    await page.goto('/dates-and-times/convert');

    await expect(page.getByRole('heading', { level: 1, name: 'Date converter' })).toBeVisible();
    const field = page.getByRole('textbox', { name: 'Date or timestamp' });
    // Arrival: now, in seconds, already converted.
    await expect(field).toHaveValue(/^\d{10}$/);
    await expect(row(page, 'Timestamp (seconds)').locator('dd')).toHaveText(
      (await field.inputValue()).trim(),
    );

    await field.fill('1700000000');
    await expect(page.locator('.dates-read b')).toHaveText('timestamp in seconds');
    await expect(row(page, 'ISO 8601 (UTC)').locator('dd')).toHaveText('2023-11-14T22:13:20Z');
    await expect(row(page, 'ISO 8601 with offset').locator('dd')).toHaveText(
      '2023-11-14T23:13:20+01:00',
    );
    await expect(row(page, 'RFC 2822').locator('dd')).toHaveText('Tue, 14 Nov 2023 22:13:20 GMT');
    await expect(row(page, 'ISO week').locator('dd')).toContainText('2023-W46-2');

    await field.fill('1700000000000');
    await expect(page.locator('.dates-read')).toContainText('timestamp in milliseconds');
    await expect(page.locator('.dates-read')).toContainText('(13 digits)');

    expect(page.url()).toMatch(/\/dates-and-times\/convert$/);
    expect(unexpected).toEqual([]);
    expect(violations).toEqual([]);
  });

  test('copies a line, says so, then the button comes back', async ({
    page,
    context,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'clipboard permission');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/dates-and-times/convert');
    await page.getByRole('textbox', { name: 'Date or timestamp' }).fill('1700000000');
    await page.getByRole('button', { name: 'Copy: ISO 8601 (UTC)' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Copied' })).toBeAttached();
    expect(
      await page.evaluate(() =>
        (
          globalThis as unknown as { navigator: { clipboard: { readText(): Promise<string> } } }
        ).navigator.clipboard.readText(),
      ),
    ).toBe('2023-11-14T22:13:20Z');
  });

  test('shows an error in place of the results, with examples (E1)', async ({ page }) => {
    await page.goto('/dates-and-times/convert');
    const field = page.getByRole('textbox', { name: 'Date or timestamp' });
    await field.fill('hello');
    await expect(page.getByRole('alert')).toContainText('neither a date nor a timestamp');
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(results(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'in 2 weeks' }).click();
    await expect(field).toHaveValue('in 2 weeks');
    await expect(results(page)).toBeVisible();
  });

  test('writes a Discord tag and reads one back', async ({ page }) => {
    await page.goto('/dates-and-times/convert');
    const field = page.getByRole('textbox', { name: 'Date or timestamp' });
    await field.fill('1700000000');
    const block = page.getByRole('region', { name: 'Integrations' });
    const code = block.locator('code');
    await expect(block.getByRole('radio', { name: 'Discord' })).toBeChecked();
    await expect(code).toHaveText('<t:1700000000:f>');
    await block.getByRole('combobox', { name: 'Style of the Discord tag' }).selectOption('R');
    await expect(code).toHaveText('<t:1700000000:R>');
    await expect(block.locator('.dates-preview')).toContainText('years ago');

    await block.getByText('Slack', { exact: true }).click();
    await field.fill('<t:1765497600:D>');
    await expect(page.locator('.dates-read')).toContainText('Discord tag');
    await expect(row(page, 'ISO 8601 (UTC)').locator('dd')).toHaveText('2025-12-12T00:00:00Z');
    await expect(block.getByRole('radio', { name: 'Discord' })).toBeChecked();
    await expect(code).toHaveText('<t:1765497600:D>');
  });

  test('writes a date tag for Telegram, Slack and HTML (D-072 § 1)', async ({ page }) => {
    await page.goto('/dates-and-times/convert');
    await page.getByRole('textbox', { name: 'Date or timestamp' }).fill('1700000000');
    const block = page.getByRole('region', { name: 'Integrations' });
    const code = block.locator('code');

    await block.getByText('Telegram', { exact: true }).click();
    await expect(code).toHaveText(
      /^<tg-time unix="1700000000" format="Dt">November 14, 2023 at 11:13\sPM \(UTC\+1\)<\/tg-time>$/,
    );
    await expect(block.getByText('For bots')).toBeVisible();
    await expect(block.locator('.dates-preview')).toContainText('Telegram will show:');

    await block.getByText('Slack', { exact: true }).click();
    await expect(code).toHaveText(/^<!date\^1700000000\^\{date_short\} \{time\}\|.+\(UTC\+1\)>$/);

    await block.getByText('HTML', { exact: true }).click();
    await expect(code).toHaveText(
      /^<time datetime="2023-11-14T22:13:20Z">Tuesday, November 14, 2023 at 11:13:20\sPM<\/time>$/,
    );
    await expect(block.getByRole('combobox')).toHaveCount(0);
    await expect(block.getByText('For bots')).toHaveCount(0);
  });

  test('moves between the platforms with the arrow keys', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard');
    await page.goto('/dates-and-times/convert');
    const block = page.getByRole('region', { name: 'Integrations' });
    await block.getByRole('radio', { name: 'Discord' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(block.getByRole('radio', { name: 'Telegram' })).toBeChecked();
    await expect(block.getByRole('radio', { name: 'Telegram' })).toBeFocused();
    await expect(block.locator('code')).toHaveText(/^<tg-time /);
    await page.keyboard.press('Tab');
    await expect(block.getByRole('combobox', { name: 'Style of the Telegram tag' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(block.getByRole('button', { name: 'Copy: Telegram tag' })).toBeFocused();
  });

  for (const width of [320, 375]) {
    test(`fits the integrations at ${String(width)} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/dates-and-times/convert');
      await page.getByRole('textbox', { name: 'Date or timestamp' }).fill('1700000000');
      const block = page.getByRole('region', { name: 'Integrations' });
      for (const name of ['Discord', 'Telegram', 'Slack', 'HTML']) {
        await block.getByText(name, { exact: true }).click();
        const right = await rightEdge(block);
        for (const label of await block.locator('.dates-platforms label').all()) {
          expect((await label.boundingBox())?.height).toBeGreaterThanOrEqual(44);
          expect(await label.evaluate(fitsItsBox)).toBe(true);
        }
        for (const part of await block
          .locator(
            '.dates-platforms, .dates-tag-code, .dates-tag-options, .dates-preview, .dates-copy',
          )
          .all()) {
          expect(await rightEdge(part)).toBeLessThanOrEqual(right + 0.5);
        }
      }
      // No sideways scrolling.
      expect(await page.locator('html').evaluate(fitsItsBox)).toBe(true);
    });
  }

  test('adds and removes a time zone, and keeps only its name', async ({ page }) => {
    await page.goto('/dates-and-times/convert');
    await page.getByRole('textbox', { name: 'Date or timestamp' }).fill('1700000000');
    await page.getByRole('button', { name: 'Add a time zone' }).click();
    await page.getByRole('combobox', { name: 'Time zone to add' }).fill('Asia/Tokyo');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    const tokyo = page.locator('.dates-zone-item').filter({ hasText: 'Tokyo' });
    await expect(tokyo).toContainText('UTC+9');
    expect(await page.evaluate(() => localStorage.getItem('zap.tool.date-converter.zones'))).toBe(
      '["Europe/Paris","UTC","Asia/Tokyo"]',
    );

    await page.getByRole('button', { name: 'Remove Tokyo' }).click();
    await expect(tokyo).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add a time zone' })).toBeFocused();
  });

  test('gives the focus back to « Add a time zone » after Add, Cancel and Escape', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'keyboard');
    await page.goto('/dates-and-times/convert');
    const add = page.getByRole('button', { name: 'Add a time zone' });
    const input = page.getByRole('combobox', { name: 'Time zone to add' });

    await add.click();
    await input.fill('Kyiv');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(add).toBeFocused();
    await expect(page.locator('.dates-zone-item').filter({ hasText: 'Kyiv' })).toHaveCount(1);
    expect(
      await page.evaluate(() => localStorage.getItem('zap.tool.date-converter.zones')),
    ).toContain('Europe/Kyiv');

    await add.click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(add).toBeFocused();

    await add.click();
    await input.press('Escape');
    await expect(add).toBeFocused();
  });

  test('keeps the page at the limits of the dates it can hold (review, 1)', async ({ page }) => {
    await page.goto('/dates-and-times/convert');
    const field = page.getByRole('textbox', { name: 'Date or timestamp' });
    for (const text of [
      '+275760-09-13T00:00Z',
      '-271821-04-20T00:00Z',
      '-271821-04-20',
      '<t:8640000000000:R>',
      '<t:8639999999999:R>',
    ]) {
      await field.fill(text);
      await expect(results(page)).toBeVisible();
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    }
  });

  test('picks a date and a time from the calendar (D-072)', async ({ page, isMobile }) => {
    // Room under the button on a computer (a shorter screen: the next test).
    if (!isMobile) await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/dates-and-times/convert');
    const field = page.getByRole('textbox', { name: 'Date or timestamp' });
    await field.fill('2026-12-14T14:32:08');
    const button = page.getByRole('button', { name: 'Pick from a calendar' });
    await button.click();
    const dialog = page.getByRole('dialog', { name: 'Pick a date and time' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('grid')).toHaveAccessibleName('December 2026');
    await expect(dialog.getByRole('gridcell', { name: 'Monday, December 14, 2026' })).toBeFocused();

    const box = await dialog.boundingBox();
    const viewport = page.viewportSize();
    if (box === null || viewport === null) throw new Error('No box');
    if (isMobile) {
      // A sheet standing on the bottom bar.
      const nav = await page.locator('.mobile-nav').first().boundingBox();
      expect(box.width).toBeCloseTo(viewport.width, 0);
      expect(Math.abs(box.y + box.height - (nav?.y ?? 0))).toBeLessThan(2);
    } else {
      // Under its button, inside the window.
      const anchor = await button.boundingBox();
      expect(box.y).toBeGreaterThan((anchor?.y ?? 0) + (anchor?.height ?? 0));
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    }

    await dialog.getByRole('gridcell', { name: 'Saturday, December 19, 2026' }).click();
    await dialog.getByRole('spinbutton', { name: 'Minutes' }).fill('05');
    await dialog.getByRole('button', { name: 'Apply' }).click();
    await expect(dialog).toBeHidden();
    await expect(field).toHaveValue('2026-12-19T14:05:08');
    await expect(row(page, 'ISO 8601 with offset').locator('dd')).toHaveText(
      '2026-12-19T14:05:08+01:00',
    );
  });

  test('keeps the calendar whole on a short screen, and still while the page is scrolled', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'a computer window');
    await page.setViewportSize({ width: 1280, height: 560 });
    await page.goto('/dates-and-times/convert');
    await page.getByRole('textbox', { name: 'Date or timestamp' }).fill('2026-12-14T14:32:08');
    await page.getByRole('button', { name: 'Pick from a calendar' }).click();
    const dialog = page.getByRole('dialog', { name: 'Pick a date and time' });
    const apply = await dialog.getByRole('button', { name: 'Apply' }).boundingBox();
    const box = await dialog.boundingBox();
    if (apply === null || box === null) throw new Error('No box');
    expect(box.y).toBeGreaterThanOrEqual(8);
    expect(box.y + box.height).toBeLessThanOrEqual(560 - 8);
    expect(apply.y + apply.height).toBeLessThanOrEqual(560);

    // The wheel over the backdrop does not move the page, so the window stays put.
    await page.mouse.move(200, 400);
    await page.mouse.wheel(0, 600);
    await expect.poll(async () => (await dialog.boundingBox())?.y).toBe(box.y);

    // The same height for the days, the months and the years.
    await dialog.getByRole('button', { name: /choose the month and year/ }).click();
    expect((await dialog.boundingBox())?.height).toBe(box.height);
    await dialog.getByRole('button', { name: /choose the year/ }).click();
    expect((await dialog.boundingBox())?.height).toBe(box.height);
  });

  test('runs the calendar with the keyboard (WAI-ARIA)', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard');
    await page.goto('/dates-and-times/convert');
    const field = page.getByRole('textbox', { name: 'Date or timestamp' });
    await field.fill('2026-12-14T14:32:08');
    const button = page.getByRole('button', { name: 'Pick from a calendar' });
    await button.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(
      dialog.getByRole('gridcell', { name: 'Monday, December 21, 2026' }),
    ).toHaveAttribute('aria-selected', 'true');
    // Escape forgets it.
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
    await expect(field).toHaveValue('2026-12-14T14:32:08');

    await page.keyboard.press('Enter');
    await page.keyboard.press('PageUp');
    await page.keyboard.press('Space');
    // The day, then the hours, minutes, seconds, « Now » and « Apply ».
    for (let tab = 0; tab < 5; tab += 1) await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Apply' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Previous month' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(field).toHaveValue('2026-11-14T14:32:08');
    await expect(button).toBeFocused();
  });

  test('works with the keyboard only', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard');
    await page.goto('/dates-and-times/convert');
    const field = page.getByRole('textbox', { name: 'Date or timestamp' });
    await field.focus();
    await page.keyboard.press('Control+A');
    await page.keyboard.type('2026-03-29 02:30');
    // The unit choice, then « Now ».
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Pick from a calendar' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('radio', { name: 'guess the unit' })).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(field).toHaveValue(/^\d{10}$/);
  });
});

test.describe('in French, in Paris', () => {
  test.use({ locale: 'fr-FR', timezoneId: 'Europe/Paris' });

  test('reads 03/04/2026 day first, and offers the other reading (A3)', async ({ page }) => {
    await page.goto('/dates-and-times/convert');
    const field = page.getByRole('textbox', { name: 'Date ou timestamp' });
    await field.fill('03/04/2026 14:30');
    const read = page.locator('.dates-read');
    await expect(read).toContainText('vendredi 3 avril 2026, 14:30');
    await expect(read).toContainText('(jour / mois)');
    await page.getByRole('button', { name: 'Lire 4 mars' }).click();
    await expect(read).toContainText('mercredi 4 mars 2026, 14:30');
    await expect(page.getByRole('button', { name: 'Lire 3 avril' })).toBeVisible();
  });

  test('moves an hour that does not exist, and lets a repeated one be the second (A6, A7)', async ({
    page,
  }) => {
    await page.goto('/dates-and-times/convert');
    const field = page.getByRole('textbox', { name: 'Date ou timestamp' });
    await field.fill('2026-03-29 02:30');
    await expect(page.locator('.dates-note').first()).toContainText(
      'n’existe pas ce jour-là à Paris',
    );
    await expect(row(page, 'ISO 8601 avec décalage').locator('dd')).toHaveText(
      '2026-03-29T03:30:00+02:00',
    );

    await field.fill('2026-10-25 02:30');
    await expect(page.locator('.dates-note').first()).toContainText('existe deux fois');
    await expect(row(page, 'ISO 8601 avec décalage').locator('dd')).toHaveText(
      '2026-10-25T02:30:00+02:00',
    );
    await page.getByRole('button', { name: /Prendre la seconde/ }).click();
    await expect(row(page, 'ISO 8601 avec décalage').locator('dd')).toHaveText(
      '2026-10-25T02:30:00+01:00',
    );
  });

  test('reads a relative expression', async ({ page }) => {
    await page.goto('/dates-and-times/convert/relative-time');
    const field = page.getByRole('textbox', { name: 'Date ou timestamp' });
    await field.fill('dans 2 semaines');
    await expect(page.locator('.dates-read b')).toContainText('dans 2 semaines, soit');
    // The alias puts the relative line first.
    await expect(results(page).locator('.dates-item').first().locator('dt')).toHaveText('Relatif');
    await expect(results(page).locator('.dates-item').first().locator('dd')).toHaveText(
      'dans 2 semaines',
    );
  });

  test('fits a 375 px phone without sideways scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/dates-and-times/convert');
    await page.getByRole('textbox', { name: 'Date ou timestamp' }).fill('1700000000');
    await expect(results(page)).toBeVisible();
    const pageWidth = await page.evaluate(
      () =>
        (globalThis as unknown as { document: { documentElement: { scrollWidth: number } } })
          .document.documentElement.scrollWidth,
    );
    expect(pageWidth).toBeLessThanOrEqual(375);
    const copy = page.getByRole('button', { name: /^Copier.*ISO 8601 \(UTC\)$/ });
    const box = await copy.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
  });
});
