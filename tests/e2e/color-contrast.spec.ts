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

test('measures a pair, previews it and fixes it with the closest passing colour', async ({
  page,
  baseURL,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/design/color-contrast');
  await expect(page.getByRole('heading', { name: 'Color contrast', exact: true })).toBeVisible();

  await page.getByRole('textbox', { name: 'Text color', exact: true }).fill('#777');
  await page.getByRole('textbox', { name: 'Background color', exact: true }).fill('white');
  await expect(page.getByText('4.47:1')).toBeVisible();
  await expect(page.getByText('Only large text and interface components pass.')).toBeVisible();
  // The preview wears the colours typed (CSS, so allowed by the policy).
  await expect(page.getByTestId('preview')).toHaveCSS('color', 'rgb(119, 119, 119)');
  await expect(page.getByTestId('preview')).toHaveCSS('background-color', 'rgb(255, 255, 255)');

  const aa = page.getByRole('list', { name: 'Text color', exact: true });
  await aa.getByRole('button', { name: /^Use · Text color for AA ·/ }).click();
  await expect(page.getByText('Only large text and interface components pass.')).toBeHidden();
  await expect(page.getByRole('textbox', { name: 'Text color', exact: true })).not.toHaveValue(
    '#777',
  );

  expect(page.url()).not.toContain('777');
  const stored = await page.evaluate<string>(
    'JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie])',
  );
  expect(stored).not.toContain('777');
  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('swaps the colours, reads translucent ones and says what it cannot read', async ({ page }) => {
  await page.goto('/design/color-contrast');
  await page.getByRole('textbox', { name: 'Text color', exact: true }).fill('rgb(0 0 0 / 50%)');
  await page.getByRole('textbox', { name: 'Background color', exact: true }).fill('hsl(0 0% 100%)');
  await expect(page.getByText(/The text is translucent/)).toBeVisible();

  await page.getByRole('button', { name: 'Swap the two colors' }).click();
  await expect(page.getByRole('textbox', { name: 'Text color', exact: true })).toHaveValue(
    'hsl(0 0% 100%)',
  );
  await expect(page.getByText(/The background is translucent/)).toBeVisible();

  await page.getByRole('textbox', { name: 'Text color', exact: true }).fill('nope');
  await expect(page.getByRole('alert')).toContainText('Not a color I can read');
});

test('fits a phone of 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/design/color-contrast');
  await page.getByRole('textbox', { name: 'Text color', exact: true }).fill('#999');
  await expect(page.getByText('2.84:1')).toBeVisible();
  const width = await page.evaluate<number>('document.documentElement.scrollWidth');
  expect(width).toBeLessThanOrEqual(320);
});
