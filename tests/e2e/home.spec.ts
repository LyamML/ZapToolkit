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

/** The sidebar of a computer screen; phones have the bottom bar instead (D-049). */
async function sidebar(page: Page): Promise<Locator> {
  const bar = page.getByRole('complementary', { name: 'Sidebar' });
  await expect(bar).toBeVisible();
  return bar;
}

/** The bottom bar of a phone (D-049). */
function bottomBar(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Quick access' });
}

/** The way home: the breadcrumb on a computer, the bottom bar on a phone (D-049). */
function homeLink(page: Page, isMobile: boolean): Locator {
  const place = isMobile ? bottomBar(page) : page.getByRole('navigation', { name: 'Breadcrumb' });
  return place.getByRole('link', { name: 'Home' });
}

/** The search button: in the sidebar on a computer, in the bottom bar on a phone. */
async function searchButton(page: Page, isMobile: boolean): Promise<Locator> {
  const place = isMobile ? bottomBar(page) : await sidebar(page);
  return place.getByRole('button', { name: /Search for a tool/ });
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
    .getByRole('region', { name: 'The 146 tools, by family' })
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

test('a family page opens from its address, with a way back home', async ({ page, isMobile }) => {
  await page.goto('/data');

  await expect(page.getByRole('heading', { level: 1, name: 'Data tools' })).toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'Filter tools' })).toHaveAttribute(
    'placeholder',
    'Filter 6 tools',
  );
  await expect(page).toHaveTitle('Data – zap');
  await homeLink(page, isMobile).click();
  await expect(page).toHaveURL(/\/$/);
});

test('the sidebar leads to a family and unfolds its first tools', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have the bottom bar instead of the sidebar (D-049).');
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

test('the sidebar collapses into a rail that stays after a reload (D-049)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'On a phone there is no sidebar, only the bottom bar.');
  await openHome(page);
  const content = page.getByRole('main');
  const wide = (await content.boundingBox())?.width ?? 0;

  await page.getByRole('button', { name: 'Collapse the sidebar' }).click();

  const bar = page.getByRole('complementary', { name: 'Sidebar' });
  const expand = bar.getByRole('button', { name: 'Expand the sidebar' });
  await expect(expand).toBeFocused();
  await expect(expand).toHaveAttribute('aria-expanded', 'false');
  expect((await bar.boundingBox())?.width).toBe(64);
  expect((await content.boundingBox())?.width).toBe(wide + 220);
  await expect(page.getByRole('banner').getByRole('button', { name: 'Tools' })).toHaveCount(0);

  await page.reload();
  await expect(expand).toBeVisible();

  // Every icon is a 44 px target, and only the families scroll.
  for (const name of ['Home', 'PDF', 'Suggest a tool', 'Settings']) {
    const box = await bar.getByRole('link', { name, exact: true }).boundingBox();
    expect([box?.width, box?.height]).toEqual([44, 44]);
  }
  const families = bar.getByRole('navigation', { name: 'Tools' });
  await expect(families).toHaveCSS('overflow-y', 'auto');
  await expect(bar.getByRole('link', { name: 'Settings', exact: true })).toBeInViewport();

  await bar.getByRole('link', { name: 'Images', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Image tools' })).toBeVisible();
  await expect(bar.getByRole('link', { name: 'Images', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );

  await expand.click();
  await expect(bar.getByRole('button', { name: 'Collapse the sidebar' })).toBeFocused();
});

test('a rail icon names itself on hover and on focus, Escape hides it (D-049)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'On a phone there is no sidebar, only the bottom bar.');
  await openHome(page);
  await page.getByRole('button', { name: 'Collapse the sidebar' }).click();
  const bar = page.getByRole('complementary', { name: 'Sidebar' });
  const pdf = bar.getByRole('link', { name: 'PDF', exact: true });
  const tip = page.locator('.rail-tip');

  await pdf.hover();
  await expect(tip).toHaveText('PDF');
  // The pointer can move onto the tooltip without losing it (WCAG 1.4.13).
  const box = await tip.boundingBox();
  if (box === null) {
    throw new Error('No tooltip');
  }
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 });
  await expect(tip).toHaveText('PDF');
  await page.mouse.move(640, 400);
  await expect(tip).toHaveCount(0);

  // From the expand button (focused after the click): search, Home, Recent, Favorites.
  for (let press = 0; press < 4; press += 1) {
    await page.keyboard.press('Tab');
  }
  await expect(bar.getByRole('link', { name: 'Favorites' })).toBeFocused();
  await expect(tip).toHaveText('Favorites');
  await page.keyboard.press('Escape');
  await expect(tip).toHaveCount(0);
});

test('on a phone, the bottom bar opens the families in a sheet (D-049)', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The bottom bar only exists on narrow screens.');
  await openHome(page);
  await expect(page.getByRole('complementary', { name: 'Sidebar' })).toBeHidden();
  const tools = bottomBar(page).getByRole('button', { name: 'Tools' });

  await tools.click();
  const sheet = page.getByRole('dialog', { name: 'Tools' });
  await expect(sheet).toBeVisible();
  // The sheet rises above the bar, which stays visible and usable (D-049).
  const dockedBar = sheet.getByRole('navigation', { name: 'Quick access' });
  await expect(dockedBar).toBeInViewport();
  const cards = await sheet.getByRole('list').boundingBox();
  const barBox = await dockedBar.boundingBox();
  expect((cards?.y ?? 0) + (cards?.height ?? 0)).toBeLessThanOrEqual(barBox?.y ?? 0);
  expect((barBox?.y ?? 0) + (barBox?.height ?? 0)).toBeCloseTo(page.viewportSize()?.height ?? 0, 0);
  // A tap in the sheet's margin keeps it; a tap on the backdrop closes it.
  const body = await sheet.locator('.tools-sheet-body').boundingBox();
  await page.mouse.click((body?.x ?? 0) + 6, (body?.y ?? 0) + 30);
  await expect(sheet).toBeVisible();
  await page.mouse.click(180, 40);
  await expect(sheet).toBeHidden();
  await expect(tools).toBeFocused();

  await tools.click();
  await dockedBar.getByRole('button', { name: 'Tools' }).click();
  await expect(sheet).toBeHidden();

  await tools.click();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(tools).toBeFocused();

  await tools.click();
  await sheet.getByRole('link', { name: /^Images/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Image tools' })).toBeVisible();
  await expect(sheet).toBeHidden();

  await bottomBar(page).getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect(bottomBar(page).getByRole('link', { name: 'Settings' })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('on a phone, the bottom bar leaves room for the end of the page', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The bottom bar only exists on narrow screens.');
  await page.goto('/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await page.mouse.wheel(0, 10_000);

  // Once scrolled to the end, the last control of the page sits above the bar.
  const last = page.getByRole('main').locator('button, a').last();
  await expect
    .poll(async () => {
      const bar = await bottomBar(page).boundingBox();
      const box = await last.boundingBox();
      return (box?.y ?? Infinity) + (box?.height ?? 0) <= (bar?.y ?? 0);
    })
    .toBe(true);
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
  isMobile,
}) => {
  await openHome(page);
  const trigger = await searchButton(page, isMobile);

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

test('the palette opens the page an alias names, for every built tool', async ({ page }) => {
  const cases = [
    ['schema to java', /\/developer\/convert\/json-schema-to-java$/],
    ['java to kotlin', /\/developer\/convert\/java-to-kotlin$/],
    ['merge pdf', /\/pdf\/merge$/],
    ['jpg to png', /\/images\/jpg-to-png$/],
    ['csv to json', /\/data\/convert\/csv-to-json$/],
  ] as const;
  for (const [query, address] of cases) {
    await openHome(page);
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: 'Search for a tool' }).fill(query);
    const option = page
      .getByRole('dialog')
      .getByRole('option')
      .filter({ hasNotText: /coming soon/ })
      .first();
    await option.click();
    await expect(page, query).toHaveURL(address);
  }
  await expect(page.locator('.conv-pick select').first()).toHaveValue('csv');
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

test('the star of a tile adds the tool to the favourites of the home page', async ({
  page,
  isMobile,
}) => {
  await page.goto('/pdf');
  // Featured and in the grid: two stars for the same favourite.
  const star = page.getByRole('button', { name: 'Add Organize PDF to favorites' }).first();

  // Always shown, not only on hover (D-033).
  await expect(star).toBeVisible();
  await star.click();
  await homeLink(page, isMobile).click();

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
  // The type converter is the only tool built in this family: it is featured.
  await expect(page.getByRole('heading', { name: 'Featured' })).toHaveCount(1);

  await page.getByRole('searchbox', { name: 'Filter tools' }).fill('base32');

  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const card = page.locator('#cat-soon-list li');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('Encoder ⇄ decoder');
  // Found by an alias, which is never shown.
  await expect(card).not.toContainText('Also');
  await expect(page.getByRole('status')).toHaveText('1 of 32 tools');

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
  await expect(names.first()).toHaveText('Images to PDF');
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

test('on a phone, tool pages show the bottom bar too, the families one tap away (D-062 § 5)', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The bottom bar only exists on narrow screens.');
  for (const path of ['/pdf/organize', '/everyday/qr-code']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(bottomBar(page)).toBeInViewport();
    await expect(page.getByRole('banner').getByRole('button', { name: 'Tools' })).toHaveCount(0);
  }

  const tools = bottomBar(page).getByRole('button', { name: 'Tools' });
  await tools.click();
  const sheet = page.getByRole('dialog', { name: 'Tools' });
  await expect(sheet).toBeVisible();
  // The sheet rises above the bar, docked in it as on the home page.
  await expect(sheet.getByRole('navigation', { name: 'Quick access' })).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(tools).toBeFocused();

  await bottomBar(page).getByRole('link', { name: 'Home' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(bottomBar(page)).toBeVisible();
});

test('on a phone, the settings carry the links of the sidebar (D-049)', async ({
  page,
  isMobile,
}) => {
  await page.goto('/settings');
  const more = page.getByRole('region', { name: 'More' });
  if (!isMobile) {
    await expect(more).toBeHidden();
    return;
  }

  await expect(more.getByRole('link')).toHaveText([
    'Favorites',
    'Suggest a tool',
    'About',
    'Shortcuts',
    'Source code',
  ]);
  await more.getByRole('link', { name: 'Shortcuts' }).click();
  await expect(page).toHaveURL(/\/keyboard-shortcuts$/);
});

test('on a phone, the tool band keeps the star on screen, the name cut short', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Only narrow screens run short of room.');
  const width = page.viewportSize()?.width ?? 0;
  for (const [path, name] of [
    ['/pdf/organize', 'Organize PDF'],
    ['/everyday/qr-code', 'QR codes'],
  ] as const) {
    await page.goto(path);
    const title = page.getByRole('heading', { level: 1, name });
    await expect(title).toBeVisible();
    const star = page.getByRole('button', { name: 'Add to favorites' });
    await expect(star).toBeInViewport({ ratio: 1 });
    const box = await title.boundingBox();
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
  }
  // The QR codes bottom bar: its last button, "More options", stays whole on screen.
  await expect(page.getByRole('button', { name: 'More options' })).toBeInViewport({ ratio: 1 });
});

test('on a computer, the tool band never cuts a name and keeps its line to two rows', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones hide the description.');
  test.setTimeout(90_000);
  const tools = [
    '/pdf/organize',
    '/everyday/qr-code',
    '/images/optimize',
    '/data/json',
    '/developer/convert',
  ];
  for (const collapsed of [false, true]) {
    for (const width of [1000, 1100, 1280, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      for (const path of tools) {
        await page.goto(path);
        if (collapsed && path === tools[0] && width === 1000) {
          await page.getByRole('button', { name: 'Collapse the sidebar' }).click();
        }
        const title = page.getByRole('heading', { level: 1 });
        await expect(title).toBeVisible();
        const where = `${path} at ${String(width)} px${collapsed ? ', rail' : ''}`;
        const cut = await title.evaluate((element) => {
          const box = element as unknown as { scrollWidth: number; clientWidth: number };
          return box.scrollWidth > box.clientWidth;
        });
        expect(cut, where).toBe(false);
        // Two rows of 14 px text at a line height of 1.4, and a pixel of rounding.
        const height = (await page.locator('.tool-band p').boundingBox())?.height ?? 0;
        expect(height, where).toBeLessThanOrEqual(2 * 14 * 1.4 + 1);
      }
    }
  }
});

test('on a phone, the QR codes bottom bar fits the screen, targets kept at 44 px', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The bottom bar only shows on narrow screens.');
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto('/everyday/qr-code');
    const more = page.getByRole('button', { name: 'More options' });
    await expect(more).toBeInViewport({ ratio: 1 });
    for (const name of ['Edit', 'Download as PNG', 'More options']) {
      const box = await page.getByRole('button', { name, exact: true }).last().boundingBox();
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
    }
  }
});
