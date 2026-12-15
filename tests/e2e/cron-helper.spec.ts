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

test.use({ locale: 'en-US', timezoneId: 'Europe/Paris' });

test('explains a cron line and lists its next runs, keeping it nowhere', async ({
  page,
  baseURL,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/dates-and-times/cron');
  await expect(page.getByRole('heading', { name: 'Cron expressions', exact: true })).toBeVisible();

  await page.getByRole('textbox', { name: 'Cron line' }).fill('30 8 * * 1-5');
  await expect(page.getByText('At 08:30, Monday to Friday', { exact: true })).toBeVisible();
  const runs = page.getByRole('list', { name: 'Next runs' }).getByRole('listitem');
  await expect(runs).toHaveCount(10);
  await expect(runs.first().locator('time')).toHaveAttribute('datetime', /T08:30:00\+01:00$/);

  await page.getByRole('combobox', { name: 'Time zone' }).selectOption('America/New_York');
  await expect(runs.first().locator('time')).toHaveAttribute('datetime', /T08:30:00-05:00$/);

  expect(page.url()).not.toContain('30');
  const stored = await page.evaluate<string>(
    'JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie])',
  );
  expect(stored).not.toContain('1-5');
  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('names the field at fault, and explains the OR rule of the days', async ({ page }) => {
  await page.goto('/dates-and-times/cron');
  const field = page.getByRole('textbox', { name: 'Cron line' });
  await field.fill('0 25 * * *');
  await expect(page.getByRole('alert')).toContainText('Field 2 (hour)');
  await field.fill('0 0 13 * FRI');
  await expect(page.getByText('At 00:00, on day 13 of the month, or on Friday')).toBeVisible();
  await expect(page.getByText(/matches either of them/)).toBeVisible();
});

test('builds a line with the builder', async ({ page }) => {
  await page.goto('/dates-and-times/cron/build');
  const minute = page.getByRole('group', { name: 'Minute' });
  await minute.getByText('Only these').click();
  await minute.getByRole('button', { name: '15', exact: true }).click();
  await minute.getByRole('button', { name: '0', exact: true }).click();
  const days = page.getByRole('group', { name: 'Day of the week' });
  await days.getByText('Only these').click();
  await expect(page.locator('.cron-built-line')).toHaveText('15 * * * 1');
  await expect(page.getByText('At minute 15, every hour, on Monday')).toBeVisible();

  // The mode names the address.
  await page.locator('label', { hasText: /^Read a line$/ }).click();
  await expect(page).toHaveURL(/\/dates-and-times\/cron$/);
  await expect(page.getByRole('textbox', { name: 'Cron line' })).toHaveValue('15 * * * 1');
});

test('fits a phone of 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/dates-and-times/cron');
  await page
    .getByRole('textbox', { name: 'Cron line' })
    .fill('30 2 * * * /usr/local/bin/backup.sh');
  await expect(page.getByRole('list', { name: 'Next runs' })).toBeVisible();
  const width = await page.evaluate<number>('document.documentElement.scrollWidth');
  expect(width).toBeLessThanOrEqual(320);
  await page.goto('/dates-and-times/cron/build');
  await page.getByRole('group', { name: 'Minute' }).getByText('Only these').click();
  const builtWidth = await page.evaluate<number>('document.documentElement.scrollWidth');
  expect(builtWidth).toBeLessThanOrEqual(320);
});
