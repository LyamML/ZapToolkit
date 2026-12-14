import { expect, test, type Locator, type Page } from '@playwright/test';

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

/** A number field by its exact name: « Decimal » is also a part of « Hexadecimal ». */
function field(page: Page, name: string): Locator {
  return page.getByRole('textbox', { name, exact: true });
}

test.use({ locale: 'en-US' });

test('converts a number as it is typed, copies it, and sends nothing', async ({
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
  await page.goto('/developer/number-bases');
  await expect(page.getByRole('heading', { name: 'Number bases', level: 1 })).toBeVisible();

  await field(page, 'Decimal').fill('255');
  await expect(field(page, 'Hexadecimal')).toHaveValue('FF');
  await expect(field(page, 'Binary')).toHaveValue('11111111');
  await expect(field(page, 'Octal')).toHaveValue('377');
  await expect(page.getByText('Size: 8 bits, 1 byte')).toBeVisible();

  // Typed the way code writes it, in another field: the others follow.
  await field(page, 'Hexadecimal').fill('0xDEAD_BEEF');
  await expect(field(page, 'Decimal')).toHaveValue('3735928559');

  await page.getByRole('button', { name: 'Copy (Decimal)' }).click();
  if (browserName === 'chromium') {
    expect(await page.evaluate<string>('navigator.clipboard.readText()')).toBe('3735928559');
  }

  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('names a wrong digit with its place, and a number of any size is exact', async ({ page }) => {
  await page.goto('/developer/number-bases');
  await field(page, 'Binary').fill('10102');
  await expect(page.getByRole('alert')).toHaveText('“2” is not a digit in binary (position 5).');

  await field(page, 'Decimal').fill(`1${'0'.repeat(60)}`);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(field(page, 'Hexadecimal')).toHaveValue((10n ** 60n).toString(16).toUpperCase());
});

test('flips the bits with the mouse and the keyboard, and the fields follow', async ({ page }) => {
  await page.goto('/developer/number-bases');
  await page.getByRole('button', { name: 'Bit 7' }).click();
  await expect(field(page, 'Decimal')).toHaveValue('128');
  await expect(field(page, 'Binary')).toHaveValue('10000000');

  await page.getByRole('button', { name: 'Bit 7' }).focus();
  await page.keyboard.press('End');
  await expect(page.getByRole('button', { name: 'Bit 0' })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(field(page, 'Decimal')).toHaveValue('129');
  await expect(page.getByRole('button', { name: 'Bit 0' })).toHaveAttribute('aria-pressed', 'true');

  await field(page, 'Decimal').fill('300');
  await expect(page.getByRole('radio', { name: '16 bits' })).toBeChecked();
});

test('opens on a negative number in two’s complement, in four widths', async ({ page }) => {
  await page.goto('/developer/number-bases/twos-complement');
  await expect(field(page, 'Decimal')).toHaveValue('-42');
  const rows = page.getByRole('region', { name: 'In 8, 16, 32 and 64 bits' }).getByRole('listitem');
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toContainText('1101 0110');
  await expect(rows.last()).toContainText('FFFF FFFF FFFF FFD6');
});

test('puts the field of the address first, and points to the encoder for a text', async ({
  page,
}) => {
  await page.goto('/developer/number-bases/hex');
  await expect(page.getByRole('textbox').first()).toHaveAccessibleName('Hexadecimal');
  await page.getByRole('link', { name: /Encoder turns text into binary/ }).click();
  await expect(page).toHaveURL(/\/developer\/encode$/);
});

test('fits a phone of 320 px, even with 64 bits and a long number', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/developer/number-bases');
  await field(page, 'Decimal').fill('-9223372036854775808');
  await expect(page.getByRole('radio', { name: '64 bits' })).toBeChecked();
  await expect(page.getByRole('group', { name: /^Byte / })).toHaveCount(8);
  const width = await page.evaluate<number>('document.documentElement.scrollWidth');
  expect(width).toBeLessThanOrEqual(320);
  // Every bit is a target a thumb can hit.
  const box = await page.getByRole('button', { name: 'Bit 0' }).boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(24);
  expect(box?.height).toBeGreaterThanOrEqual(40);
});
