import { expect, test, type Page } from '@playwright/test';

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

/** The line of a zone in the list. */
function zone(page: Page, city: string) {
  return page.locator('.tz-zone').filter({ has: page.locator('.tz-where b', { hasText: city }) });
}

const STORED = (page: Page) =>
  page.evaluate<string>(
    'JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie])',
  );

test.describe('in English, in Paris', () => {
  test.use({ locale: 'en-GB', timezoneId: 'Europe/Paris' });

  test('writes a picked time in every zone, adds a zone, and keeps only the list (nominal)', async ({
    page,
    baseURL,
  }) => {
    const unexpected = watchNetwork(page, baseURL);
    const violations = watchPolicy(page);
    await page.goto('/dates-and-times/time-zones');
    await expect(page.getByRole('heading', { level: 1, name: 'Time zones' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Now' })).toHaveAttribute('aria-pressed', 'true');
    await expect(zone(page, 'Paris')).toContainText('Reference');

    await page.getByLabel('Date', { exact: true }).fill('2026-07-01');
    await page.getByLabel('Time', { exact: true }).fill('23:30');
    await expect(page.getByRole('button', { name: 'Now' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(zone(page, 'Tokyo').locator('.tz-clock')).toHaveText('6:30 AM');
    await expect(zone(page, 'Tokyo')).toContainText('+1 day');
    await expect(zone(page, 'Tokyo')).toContainText('UTC+9');
    await expect(zone(page, 'London').locator('.tz-clock')).toHaveText('10:30 PM');
    await expect(zone(page, 'London')).toContainText('Summer time');
    await expect(zone(page, 'New York')).toContainText('EDT');
    await expect(
      page.getByRole('heading', { name: 'Clock changes in Paris in 2026' }),
    ).toBeVisible();
    await expect(page.getByText('Sunday, March 29, 2026, 02:00 becomes 03:00')).toBeVisible();

    await page.getByRole('button', { name: 'Add a zone' }).click();
    await page.getByRole('searchbox', { name: 'City, country or time zone name' }).fill('sydney');
    await page.getByRole('button', { name: /Add Sydney, Australia/ }).click();
    await expect(zone(page, 'Sydney').locator('.tz-clock')).toHaveText('7:30 AM');
    await expect(page.getByRole('status').filter({ hasText: 'Sydney added.' })).toBeAttached();

    // Only the names of the zones are kept by the tool: no date, no time.
    expect(await page.evaluate(() => localStorage.getItem('zap.tool.time-zones.zones'))).toBe(
      '["Europe/Paris","Europe/London","America/New_York","Asia/Tokyo","Australia/Sydney"]',
    );
    expect(await STORED(page)).not.toContain('23:30');
    await page.reload();
    await expect(zone(page, 'Sydney')).toBeVisible();
    expect(page.url()).toMatch(/\/dates-and-times\/time-zones$/);
    expect(unexpected).toEqual([]);
    expect(violations).toEqual([]);
  });

  test('follows the clock, second by second, until a time is picked', async ({ page }) => {
    await page.goto('/dates-and-times/time-zones');
    const clock = zone(page, 'Tokyo').locator('.tz-clock');
    await expect(clock).toHaveText(/^\d{1,2}:\d{2}:\d{2} [AP]M$/);
    const first = await clock.textContent();
    await expect(clock).not.toHaveText(first ?? '');
    await page.getByLabel('Time', { exact: true }).fill('09:00');
    await expect(clock).toHaveText('5:00 PM');
    await page.getByRole('button', { name: 'Now' }).click();
    await expect(clock).toHaveText(/^\d{1,2}:\d{2}:\d{2} [AP]M$/);
  });

  test('finds the hours when everyone is at work, and sets the time from the planner', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem('zap.tool.time-zones.zones', '["Europe/Paris","America/New_York"]');
    });
    await page.goto('/dates-and-times/time-zones/meeting-planner');
    await expect(page.getByRole('button', { name: 'Now' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await page.getByLabel('Date', { exact: true }).fill('2026-12-11');
    await expect(
      page.getByText('Everyone is at work from 15:00 to 18:00 (Paris time).'),
    ).toBeVisible();
    const table = page.getByRole('table', { name: /Hours of Friday, December 11, 2026 in Paris/ });
    await expect(table.locator('td.is-all')).toHaveCount(6);
    await table.getByRole('button', { name: 'Set the time to 16:00' }).click();
    await expect(page.getByLabel('Time', { exact: true })).toHaveValue('16:00');
    await expect(zone(page, 'New York').locator('.tz-clock')).toHaveText('10:00 AM');
    await expect(table.getByRole('button', { name: 'Set the time to 16:00' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('says a time that does not exist, and the days that have 23 hours', async ({ page }) => {
    await page.goto('/dates-and-times/time-zones/converter');
    await page.getByLabel('Date', { exact: true }).fill('2026-03-29');
    await page.getByLabel('Time', { exact: true }).fill('02:30');
    await expect(page.getByText(/does not exist that day in Paris/)).toBeVisible();
    await expect(page.getByRole('table').getByRole('columnheader')).toHaveCount(24);
  });

  test('puts zones in order, removes them, and never empties the list', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'keyboard');
    await page.goto('/dates-and-times/time-zones');
    await page.getByRole('button', { name: 'Move Tokyo up' }).click();
    await expect(page.locator('.tz-where b')).toHaveText(['Paris', 'London', 'Tokyo', 'New York']);
    await expect(page.getByRole('button', { name: 'Move Tokyo up' })).toBeFocused();
    await page.getByRole('button', { name: 'Remove London' }).click();
    await page.getByRole('button', { name: 'Remove New York' }).click();
    await page.getByRole('button', { name: 'Remove Tokyo' }).click();
    await expect(page.locator('.tz-where b')).toHaveText(['Paris']);
    // aria-disabled: Playwright waits for it to be enabled, the click is the user's.
    await page.getByRole('button', { name: 'Remove Paris' }).click({ force: true });
    await expect(page.getByText('At least one zone stays in the list.')).toBeAttached();
    expect(await page.evaluate(() => localStorage.getItem('zap.tool.time-zones.zones'))).toBe(
      '["Europe/Paris"]',
    );
  });

  test('searches with the keyboard only, and closes with Escape', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard');
    await page.goto('/dates-and-times/time-zones');
    await page.getByRole('button', { name: 'Add a zone' }).focus();
    await page.keyboard.press('Enter');
    const search = page.getByRole('searchbox', { name: 'City, country or time zone name' });
    await expect(search).toBeFocused();
    await search.fill('atlantis');
    await expect(page.getByText('No zone found for “atlantis”.')).toBeVisible();
    await search.fill('dubai');
    await page.keyboard.press('Enter');
    await expect(zone(page, 'Dubai')).toBeVisible();
    await page.getByRole('button', { name: 'Add a zone' }).click();
    await page.keyboard.press('Escape');
    await expect(search).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add a zone' })).toBeFocused();
  });

  test('copies the times of the list', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'clipboard permission');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/dates-and-times/time-zones');
    await page.getByLabel('Date', { exact: true }).fill('2026-07-01');
    await page.getByLabel('Time', { exact: true }).fill('09:30');
    await page.getByRole('button', { name: 'Copy the times' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Times copied.' })).toBeAttached();
    const text = await page.evaluate(() =>
      (
        globalThis as unknown as { navigator: { clipboard: { readText(): Promise<string> } } }
      ).navigator.clipboard.readText(),
    );
    expect(text.split(/\r?\n/)).toEqual([
      'Paris: Wed, Jul 1, 9:30 AM (UTC+2)',
      'London: Wed, Jul 1, 8:30 AM (UTC+1)',
      'New York: Wed, Jul 1, 3:30 AM (UTC\u22124)',
      'Tokyo: Wed, Jul 1, 4:30 PM (UTC+9)',
    ]);
  });
});

test.describe('in French, in Paris', () => {
  test.use({ locale: 'fr-FR', timezoneId: 'Europe/Paris' });

  test('finds a zone by the name of its country, in French', async ({ page }) => {
    await page.goto('/dates-and-times/time-zones');
    await expect(page.getByRole('heading', { level: 1, name: 'Fuseaux horaires' })).toBeVisible();
    await expect(zone(page, 'Londres')).toBeVisible();
    await page.getByRole('button', { name: 'Ajouter un fuseau' }).click();
    await page.getByRole('searchbox', { name: 'Ville, pays ou nom du fuseau' }).fill('Inde');
    await page.getByRole('button', { name: /Ajouter Kolkata, Inde/ }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Kolkata ajouté.' })).toBeAttached();
    await page.getByLabel('Date', { exact: true }).fill('2026-12-11');
    await page.getByLabel('Heure', { exact: true }).fill('14:30');
    await expect(zone(page, 'New York').locator('.tz-clock')).toHaveText('08:30');
    await expect(page.getByText('Changements d’heure à Paris en 2026')).toBeVisible();
  });
});

test.describe('on a 320 px phone', () => {
  test.use({ locale: 'en-GB', timezoneId: 'Europe/Paris' });

  test('fits without sideways scrolling, the planner scrolling inside its own frame', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/dates-and-times/time-zones');
    await expect(zone(page, 'Tokyo')).toBeVisible();
    const widths = await page.evaluate(() => {
      const document = (
        globalThis as unknown as {
          document: {
            documentElement: { scrollWidth: number };
            querySelector(selector: string): { scrollWidth: number; clientWidth: number };
          };
        }
      ).document;
      const frame = document.querySelector('.tz-scroll');
      return {
        page: document.documentElement.scrollWidth,
        frame: frame.scrollWidth,
        shown: frame.clientWidth,
      };
    });
    expect(widths.page).toBeLessThanOrEqual(320);
    expect(widths.frame).toBeGreaterThan(widths.shown);
    const remove = await page.getByRole('button', { name: 'Remove Tokyo' }).boundingBox();
    expect(remove?.width).toBeGreaterThanOrEqual(44);
    expect(remove?.height).toBeGreaterThanOrEqual(44);
    const hour = await page.getByRole('button', { name: 'Set the time to 12:00' }).boundingBox();
    expect(hour?.height).toBeGreaterThanOrEqual(44);
  });
});
