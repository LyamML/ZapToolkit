import { expect, test, type Page } from '@playwright/test';

/** Every request that leaves the site, or that is not a plain GET. */
function watchNetwork(page: Page, baseURL: string | undefined): string[] {
  const unexpected: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    const local = url.startsWith('data:') || (baseURL !== undefined && url.startsWith(baseURL));
    if (!local || request.method() !== 'GET') unexpected.push(`${request.method()} ${url}`);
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

/** The bits of the DOM these checks read (the end-to-end tests are typed without the DOM). */
interface Box {
  getBoundingClientRect(): {
    readonly top: number;
    readonly right: number;
    readonly width: number;
    readonly height: number;
  };
}
interface Scroller {
  readonly scrollWidth: number;
  readonly clientWidth: number;
}
type Browser = typeof globalThis & {
  readonly document: { readonly documentElement: Scroller };
  readonly navigator: { readonly clipboard: { readText(): Promise<string> } };
};

/** « From » comes first, « To » second; each is named after its unit (« Value in mile »). */
const fromField = (page: Page) => page.getByRole('textbox', { name: /^Value in / }).first();
const toField = (page: Page) => page.getByRole('textbox', { name: /^Value in / }).nth(1);

test('converts as you type, without a request or a change of address (nominal, STRIDE)', async ({
  page,
  baseURL,
}) => {
  const violations = watchPolicy(page);
  await page.goto('/math/units/temperature');
  await expect(toField(page)).toHaveValue('22.2222222222');
  await expect(page.getByText('°C = (°F − 32) × 5 ⁄ 9')).toBeVisible();

  const unexpected = watchNetwork(page, baseURL);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await fromField(page).fill('');
  await fromField(page).pressSequentially('98.6');
  await expect(toField(page)).toHaveValue('37');
  await expect(page).toHaveURL(/\/math\/units\/temperature$/);
  expect(requests).toEqual([]);
  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('types in « To », swaps, and refuses what is not a number (A1, A3, E1)', async ({ page }) => {
  await page.goto('/math/units/bytes');
  await expect(toField(page)).toHaveValue('465.661287308');
  await toField(page).fill('1');
  await expect(fromField(page)).toHaveValue('1.073741824');

  await page.getByRole('button', { name: 'Swap: GiB to GB' }).click();
  await expect(fromField(page)).toHaveValue('1.073741824');
  await expect(page.getByRole('combobox', { name: 'Unit to convert from' })).toHaveValue('gib');

  await fromField(page).fill('12,,5');
  await expect(fromField(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('This is not a number.')).toBeVisible();
  await expect(toField(page)).toHaveValue('');
});

test('changes category from the keyboard, on the example of each category (A4)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Keyboard on a computer');
  await page.goto('/math/units');
  const length = page.getByRole('tab', { name: 'Length' });
  await expect(length).toHaveAttribute('aria-selected', 'true');
  await length.focus();
  await page.keyboard.press('End');
  const fuel = page.getByRole('tab', { name: 'Fuel economy' });
  await expect(fuel).toBeFocused();
  await expect(fuel).toHaveAttribute('aria-selected', 'true');
  await expect(fromField(page)).toHaveValue('6');
  await expect(page).toHaveURL(/\/math\/units$/);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('combobox', { name: 'Unit to convert from' })).toBeFocused();
});

test('puts the twelve categories on one line on a computer, at 1280 and 1180 px (D-069 § 1)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Computer layout');
  // 1180 px is where the owner found the old pills on two lines, sidebar open.
  for (const width of [1280, 1180]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/math/units');
    await expect(page.getByRole('tab')).toHaveCount(12);
    await expect(page.getByRole('button', { name: /^Category:/ })).toBeHidden();
    const tops = await page
      .getByRole('tab')
      .evaluateAll((tabs: Box[]) => tabs.map((tab) => Math.round(tab.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    const bar = page.getByRole('tablist', { name: 'Category' });
    const overflow = await bar.evaluate(
      (element: Scroller) => element.scrollWidth - element.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  }
});

test('between 900 and 1 100 px, the bar fades where it scrolls and the name stays whole', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Computer layout');
  for (const width of [960, 1100]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/math/units');
    await expect(page.getByRole('tab', { name: 'Length' })).toBeVisible();
    const bar = page.getByRole('tablist', { name: 'Category' });
    const overflow = await bar.evaluate(
      (element: Scroller) => element.scrollWidth - element.clientWidth,
    );
    if (overflow > 1) {
      await expect(bar).toHaveClass(/is-more-after/);
      const next = page.getByRole('button', { name: 'Next categories' });
      await next.click();
      await expect(bar).toHaveClass(/is-more-before/);
      await expect(page.getByRole('button', { name: 'Previous categories' })).toBeVisible();
    } else {
      await expect(bar).not.toHaveClass(/is-more-after/);
    }
    const title = page.getByRole('heading', { level: 1, name: 'Unit converter' });
    const cut = await title.evaluate(
      (element: Scroller) => element.scrollWidth - element.clientWidth,
    );
    expect(cut).toBeLessThanOrEqual(1);
  }
});

test('in French at 960 px, the name of the tool is whole in its band (D-057 § 4)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Computer layout');
  await page.setViewportSize({ width: 960, height: 800 });
  await page.goto('/math/units');
  await page.getByRole('combobox', { name: /language|langue/i }).selectOption('fr');
  const title = page.getByRole('heading', { level: 1, name: 'Convertisseur d’unités' });
  await expect(title).toBeVisible();
  const cut = await title.evaluate(
    (element: Scroller) => element.scrollWidth - element.clientWidth,
  );
  expect(cut).toBeLessThanOrEqual(1);
  await expect(page.getByRole('button', { name: 'Ajouter aux favoris' })).toBeVisible();
});

test('on a phone, the categories are a menu above the bottom bar (D-069 § 1, mobile)', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Phone layout only');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/math/units');
  await expect(page.getByRole('tablist')).toBeHidden();
  const button = page.getByRole('button', { name: 'Category: Length' });
  await button.click();
  const menu = page.getByRole('menu', { name: 'Category' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitemradio')).toHaveCount(12);
  await expect(menu.getByRole('menuitemradio', { name: 'Length' })).toBeFocused();

  const nav = page.getByRole('navigation').last();
  const menuBox = await menu.boundingBox();
  const navBox = await nav.boundingBox();
  expect((menuBox?.y ?? 0) + (menuBox?.height ?? 0)).toBeLessThanOrEqual(navBox?.y ?? 0);
  const sizes = await menu
    .getByRole('menuitemradio')
    .evaluateAll((items: Box[]) => items.map((item) => item.getBoundingClientRect()));
  for (const size of sizes) expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44);

  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();

  await button.click();
  await menu.getByRole('menuitemradio', { name: 'Energy' }).click();
  await expect(page.getByRole('button', { name: 'Category: Energy' })).toBeFocused();
  await expect(fromField(page)).toHaveValue('1');
  await expect(toField(page)).toHaveValue('4.184');
});

test('on a phone, values are never cut and the site bar stays (mobile)', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Phone layout only');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/math/units/energy');
  await expect(page.getByRole('button', { name: 'Category: Energy' })).toBeVisible();
  await expect(page.getByRole('navigation').last()).toBeVisible();

  const width = page.viewportSize()?.width ?? 0;
  const pageWidth = await page.evaluate(
    () => (globalThis as Browser).document.documentElement.scrollWidth,
  );
  expect(pageWidth).toBeLessThanOrEqual(width);
  const cut = await page
    .locator('.unit-row-value')
    .evaluateAll(
      (values: Scroller[]) =>
        values.filter((value) => value.scrollWidth > value.clientWidth + 1).length,
    );
  expect(cut).toBe(0);
  const boxes = await page
    .locator('.unit-row')
    .evaluateAll((rows: Box[]) => rows.map((row) => row.getBoundingClientRect().right));
  for (const right of boxes) expect(right).toBeLessThanOrEqual(width);
});

test('copies a value of the list without grouping (A6)', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Clipboard permission');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/math/units');
  const copy = page.getByRole('button', { name: /^Copy 160,934\.4\scm$/ });
  await copy.click();
  await expect(page.getByRole('status').filter({ hasText: 'Copied' })).toHaveCount(1);
  await expect(copy).toHaveText('Copied');
  const copied = await page.evaluate(() => (globalThis as Browser).navigator.clipboard.readText());
  expect(copied).toBe('160934.4');
});
