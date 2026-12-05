import { expect, test, type Locator, type Page } from '@playwright/test';

import { useMockupFavorites } from './fixtures/mockupFavorites';

/** Texts of the PDF organiser that these tests wait for (English, D-042). */
const ORGANIZER_TITLE = 'Organize PDF';
const ORGANIZER_FILE_ADDED = '1 file added.';

/** Ctrl K works once the page is drawn: before that, React has not set its listener. */
async function openHome(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

/** The sidebar, shown first when it is a drawer (phone). */
async function sidebar(page: Page): Promise<Locator> {
  const menu = page.getByRole('button', { name: 'Show the sidebar' });
  if (await menu.isVisible()) {
    await menu.click();
  }
  const bar = page.getByRole('complementary', { name: 'Sidebar' });
  await expect(bar).toBeVisible();
  return bar;
}

test('home page asks what to do with a file', async ({ page }) => {
  await page.goto('/');

  await expect(
    page.getByRole('heading', { level: 1, name: 'What shall we do with this file?' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /Drop any file/ })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test.describe('in a French browser', () => {
  test.use({ locale: 'fr-FR' });

  test('the site speaks French from the start (D-042)', async ({ page }) => {
    await page.goto('/');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Qu’est-ce qu’on fait de ce fichier ?' }),
    ).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Langue' })).toHaveValue('fr');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  });
});

test('the language menu switches to French and the choice survives a reload', async ({ page }) => {
  await openHome(page);

  await page.getByRole('combobox', { name: 'Language' }).selectOption('fr');

  await expect(
    page.getByRole('heading', { level: 1, name: 'Qu’est-ce qu’on fait de ce fichier ?' }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Langue' })).toHaveValue('fr');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');

  await page.getByRole('combobox', { name: 'Langue' }).selectOption('en');
  await expect(
    page.getByRole('heading', { level: 1, name: 'What shall we do with this file?' }),
  ).toBeVisible();
});

test('home page sends no request to another origin', async ({ page, baseURL }) => {
  const foreignRequests: string[] = [];
  page.on('request', (request) => {
    if (baseURL !== undefined && !request.url().startsWith(baseURL)) {
      foreignRequests.push(request.url());
    }
  });

  await page.goto('/');
  await page.waitForLoadState('networkidle');

  expect(foreignRequests).toEqual([]);
});

test('the favourites panel lists the last favourites, a link once built', async ({ page }) => {
  await useMockupFavorites(page);
  await page.goto('/');
  const favorites = page.getByRole('region', { name: 'Your favorites' });

  await expect(favorites.getByRole('listitem')).toHaveText([
    /Organize PDF/,
    /Optimize and convert/,
    /QR codes/,
    /JSON workshop/,
    /Date converter/,
  ]);
  await expect(favorites.getByRole('link', { name: /Organize PDF/ })).toBeVisible();
  await expect(favorites.getByRole('link', { name: 'All 5 →' })).toHaveAttribute(
    'href',
    '/favorites',
  );
});

test('a PDF dropped on the home page opens in the PDF organiser, then shows in the recent files', async ({
  page,
}) => {
  await page.goto('/');

  await page.getByTestId('hero-file-input').setInputFiles('public/exemples/exemple.pdf');

  await expect(page).toHaveURL(/\/pdf\/organize$/);
  await expect(page.getByText(ORGANIZER_FILE_ADDED)).toBeVisible();

  await page.goBack();
  const recent = page.getByRole('region', { name: 'Recent files' });
  await expect(recent.getByRole('link', { name: /exemple\.pdf/ })).toHaveAttribute(
    'href',
    '/pdf/organize',
  );
});

test('a quick access card opens its tool without reloading the page', async ({ page }) => {
  await openHome(page);
  await page.evaluate(() => {
    (globalThis as unknown as { marker: boolean }).marker = true;
  });

  await page
    .getByRole('region', { name: 'Quick access' })
    .getByRole('link', { name: 'Organize PDF' })
    .click();

  await expect(page).toHaveURL(/\/pdf\/organize$/);
  await expect(page.getByRole('heading', { level: 1, name: ORGANIZER_TITLE })).toBeVisible();
  expect(await page.evaluate(() => (globalThis as unknown as { marker?: boolean }).marker)).toBe(
    true,
  );
});

test('a family card opens the page of the family', async ({ page }) => {
  await page.goto('/');

  await page
    .getByRole('region', { name: 'The 145 tools, by family' })
    .getByRole('link', { name: /PDF/ })
    .click();

  await expect(page).toHaveURL(/\/pdf$/);
  await expect(page.getByRole('heading', { level: 1, name: 'PDF tools' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Featured' })).toBeVisible();
  await expect(
    page.getByRole('main').getByText('Merge, split, reorder and rotate pages.').first(),
  ).toBeVisible();
  await expect(page).toHaveTitle('PDF – zap');
});

test('a family page opens from its address, with a trail back home', async ({ page }) => {
  await page.goto('/data');

  await expect(page.getByRole('heading', { level: 1, name: 'Data tools' })).toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'Filter tools' })).toHaveAttribute(
    'placeholder',
    'Filter 6 tools',
  );
  await expect(page).toHaveTitle('Data – zap');
  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('link', { name: 'Home' })
    .click();
  await expect(page).toHaveURL(/\/$/);
});

test('the sidebar leads to a family and unfolds its first tools', async ({ page }) => {
  await openHome(page);
  const bar = await sidebar(page);

  await bar.getByRole('link', { name: /^Images/ }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Image tools' })).toBeVisible();
  const reopened = await sidebar(page);
  await expect(reopened.getByRole('button', { name: 'Fold Images' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(reopened.getByRole('link', { name: 'All 22 Images tools →' })).toBeVisible();
});

test('on a phone, the sidebar is a drawer that closes once a page is chosen', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The drawer only exists on narrow screens.');
  await openHome(page);
  const bar = page.getByRole('complementary', { name: 'Sidebar' });
  await expect(bar).toBeHidden();

  await (await sidebar(page)).getByRole('link', { name: 'Settings' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect(bar).toBeHidden();
});

test('a folded sidebar stays folded after a reload', async ({ page, isMobile }) => {
  test.skip(isMobile, 'On a phone the sidebar is a drawer, never folded.');
  await openHome(page);

  await page.getByRole('button', { name: 'Hide the sidebar' }).click();
  await expect(page.getByRole('complementary', { name: 'Sidebar' })).toBeHidden();
  await page.reload();

  await expect(page.getByRole('complementary', { name: 'Sidebar' })).toBeHidden();
  await page.getByRole('button', { name: 'Show the sidebar' }).click();
  await expect(page.getByRole('complementary', { name: 'Sidebar' })).toBeVisible();
});

test('the theme button switches to dark and the choice survives a reload', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await page.reload();

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeVisible();
});

test('the search palette reaches every tool, by name or by a former page name', async ({
  page,
}) => {
  await openHome(page);
  const trigger = (await sidebar(page)).getByRole('button', { name: /Search for a tool/ });

  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Search for a tool' });
  const field = dialog.getByRole('combobox', { name: 'Search for a tool' });
  await expect(field).toBeFocused();

  await field.fill('gitignore');
  await expect(dialog.getByRole('option')).toHaveText([/\.gitignore generator\s*coming soon/]);

  await field.fill('jpg to webp');
  await expect(dialog.getByRole('option', { name: /Optimize and convert/ })).toBeVisible();

  // French names are found from the English interface too (D-042).
  await field.fill('fusionner');
  await expect(dialog.getByRole('option', { name: /Organize PDF/ })).toBeVisible();

  await field.fill('xyz');
  await expect(dialog.getByText('No tool matches “xyz”.')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('Ctrl K, the arrows and Enter open a tool from the palette', async ({ page }) => {
  await openHome(page);

  await page.keyboard.press('Control+k');
  const field = page.getByRole('combobox', { name: 'Search for a tool' });
  await field.fill('pdf');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('dialog').getByRole('option', { selected: true })).toHaveText(
    /Organize PDF/,
  );
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(/\/pdf\/organize$/);
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: ORGANIZER_TITLE })).toBeVisible();
});

test('the palette keeps the focus inside while open', async ({ page }) => {
  await openHome(page);
  await page.keyboard.press('Control+k');

  const focusInside = page.getByRole('dialog').locator(':focus');
  for (let press = 0; press < 4; press += 1) {
    await page.keyboard.press('Tab');
    await expect(focusInside).toHaveCount(1);
  }
});

test('the star of a tile adds the tool to the favourites of the home page', async ({ page }) => {
  await page.goto('/pdf');
  // Featured and in the grid: two stars for the same favourite.
  const star = page.getByRole('button', { name: 'Add Organize PDF to favorites' }).first();

  // Always shown, not only on hover (D-033).
  await expect(star).toBeVisible();
  await star.click();
  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('link', { name: 'Home' })
    .click();

  const favorites = page.getByRole('region', { name: 'Your favorites' });
  await expect(favorites.getByRole('link', { name: /Organize PDF/ })).toBeVisible();
});

test('turning the recent files off removes them from the home page, after a reload too', async ({
  page,
}) => {
  await page.goto('/settings');

  const recentFiles = page.getByRole('switch', { name: 'Recent files', exact: true });
  await recentFiles.click();
  await expect(recentFiles).toHaveAttribute('aria-checked', 'false');
  await page.reload();
  await expect(page.getByRole('switch', { name: 'Recent files', exact: true })).toHaveAttribute(
    'aria-checked',
    'false',
  );

  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Your favorites' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Recent files' })).toHaveCount(0);
});

test('a family page filters its tools by alias and opens "Coming soon" for a match', async ({
  page,
}) => {
  await page.goto('/developer');
  const toggle = page.getByRole('button', { name: 'Coming soon' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  // Nothing built in this family yet: no featured section.
  await expect(page.getByRole('heading', { name: 'Featured' })).toHaveCount(0);

  await page.getByRole('searchbox', { name: 'Filter tools' }).fill('base32');

  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const card = page.locator('#cat-soon-list li');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('Encoder ⇄ decoder');
  // Found by an alias, which is never shown.
  await expect(card).not.toContainText('Also');
  await expect(page.getByRole('status')).toHaveText('1 of 31 tools');

  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByRole('status')).toHaveText('');
});

test('a family page sorts its tools, one order at a time', async ({ page }) => {
  await page.goto('/pdf');
  await page.getByRole('button', { name: 'Coming soon' }).click();
  const names = page.locator('#cat-soon-list strong');
  await expect(names.first()).toHaveText('Stamp a PDF');

  await page.getByRole('group', { name: 'Sort' }).getByRole('button', { name: 'A–Z' }).click();

  await expect(page.getByRole('button', { name: 'A–Z' })).toHaveAttribute('aria-pressed', 'true');
  await expect(names.first()).toHaveText('Flatten a PDF form');
});

test('on a phone, a strip of families scrolls on top of a family page', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/developer');

  const strip = page.getByRole('navigation', { name: 'Categories', exact: true });
  await expect(strip).toBeVisible();
  await expect(strip.getByRole('link', { name: 'Developer' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  // The strip scrolls; the page itself does not get wider than the screen.
  const pageWidth = await page.evaluate(
    () =>
      (globalThis as unknown as { document: { documentElement: { scrollWidth: number } } }).document
        .documentElement.scrollWidth,
  );
  expect(pageWidth).toBeLessThanOrEqual(375);
  await strip.getByRole('link', { name: 'PDF' }).click();
  await expect(page).toHaveURL(/\/pdf$/);
  await expect(page.getByRole('heading', { level: 1, name: 'PDF tools' })).toBeVisible();
});

test('on a computer, the strip stays hidden: the sidebar lists the families', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/pdf');

  await expect(page.getByRole('navigation', { name: 'Categories', exact: true })).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Other categories' })).toBeVisible();
});
