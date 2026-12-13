import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * The site's bottom bar on every page of a phone, tool pages included (D-062 § 5): each
 * tool's own bar of actions stands right on it, and nothing of the page hides behind them.
 */

interface ToolPage {
  readonly path: string;
  /** The tool's own bar at the bottom of a phone. */
  readonly bar: string;
  /** Loads something to work on, when the tool starts empty. */
  readonly load?: (page: Page) => Promise<void>;
  /** Closes the drawer of settings that a phone opens at first. */
  readonly closeDrawer?: (page: Page) => Promise<void>;
}

async function closeDrawer(page: Page): Promise<void> {
  const close = page.getByRole('button', { name: 'Close' });
  if (await close.isVisible()) {
    await close.click();
  }
}

async function tryExample(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Try with an example' }).first().click();
}

const TOOL_PAGES: readonly ToolPage[] = [
  {
    path: '/pdf/organize',
    bar: '.m-bottom',
    load: async (page) => {
      await tryExample(page);
      await expect(page.getByRole('button', { name: 'Actions' })).toBeVisible();
    },
  },
  {
    path: '/pdf/edit',
    bar: '.ed-phone-bar',
    load: async (page) => {
      await tryExample(page);
      await expect(page.getByText('Pages · 2')).toBeAttached();
    },
  },
  { path: '/everyday/qr-code', bar: '.qr-bottom', closeDrawer },
  {
    path: '/images/optimize',
    bar: '.img-bottom',
    load: async (page) => {
      await tryExample(page);
      await expect(page.getByRole('button', { name: 'Download', exact: true })).toBeVisible();
    },
    closeDrawer,
  },
  { path: '/data/json', bar: '.json-bottom' },
  { path: '/developer/convert', bar: '.json-bottom' },
];

const WIDTHS = [320, 375, 414] as const;

function siteBar(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Quick access' });
}

async function box(locator: Locator): Promise<{ top: number; bottom: number }> {
  const found = await locator.boundingBox();
  if (found === null) {
    throw new Error('Not on screen');
  }
  return { top: found.y, bottom: found.y + found.height };
}

async function scrollToEnd(page: Page): Promise<void> {
  await page.evaluate(() => {
    // Written as page code: the end-to-end tests are typed without the DOM library.
    const view = globalThis as unknown as {
      scrollTo: (x: number, y: number) => void;
      document: { documentElement: { scrollHeight: number } };
    };
    view.scrollTo(0, view.document.documentElement.scrollHeight);
  });
}

test.describe('on a phone, the site’s bottom bar on every page (D-062 § 5)', () => {
  test.skip(({ isMobile }) => !isMobile, 'The bottom bar only exists on narrow screens.');

  for (const tool of TOOL_PAGES) {
    test(`${tool.path}: the tool's bar stands right on the site's, the end of the page clear`, async ({
      page,
    }) => {
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 740 });
        await page.goto(tool.path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await tool.load?.(page);
        const where = `${tool.path} at ${String(width)} px`;

        // The site's bar, at the bottom edge; no families button left at the top.
        const nav = siteBar(page);
        await expect(nav, where).toBeInViewport({ ratio: 1 });
        await expect(page.getByRole('banner').getByRole('button', { name: 'Tools' })).toHaveCount(
          0,
        );
        const navBox = await box(nav);
        expect(navBox.bottom, where).toBeCloseTo(740, 0);

        // The tool's bar right on top of it: no gap, no overlap.
        const bar = page.locator(tool.bar);
        await expect(bar, where).toBeInViewport({ ratio: 1 });
        const barBox = await box(bar);
        expect(Math.abs(barBox.bottom - navBox.top), where).toBeLessThanOrEqual(1);

        // Scrolled to the end, the last thing of the page clears both bars (a sticky bar
        // has come back to its place above the help by then), with no more than a little
        // room left under it: the space is not reserved twice.
        await tool.closeDrawer?.(page);
        await scrollToEnd(page);
        const last = page
          .getByRole('main')
          .locator('button, a, summary, h2, p')
          .filter({ visible: true })
          .last();
        await expect
          .poll(async () => (await box(last)).bottom, { message: where })
          .toBeLessThanOrEqual((await box(nav)).top);
        const lastBox = await box(last);
        const barNow = await box(bar);
        const clear = lastBox.bottom <= barNow.top || lastBox.top >= barNow.bottom;
        expect(clear, where).toBe(true);
        const floor = lastBox.bottom <= barNow.top ? barNow.top : (await box(nav)).top;
        expect(floor - lastBox.bottom, where).toBeLessThan(100);
      }
    });
  }

  test('the status line of the text tools stays above their bar of actions', async ({ page }) => {
    for (const path of ['/data/json', '/data/convert', '/developer/convert', '/developer/encode']) {
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 740 });
        await page.goto(path);
        await closeDrawer(page);
        const status = page.locator('.json-status').first();
        await expect(status).toBeAttached();
        const statusBox = await box(status);
        const barBox = await box(page.locator('.json-bottom'));
        expect(statusBox.bottom, `${path} at ${String(width)} px`).toBeLessThanOrEqual(
          barBox.top + 1,
        );
      }
    }
  });

  test('a tool drawer opens right above the tool bar, both above the site’s bar', async ({
    page,
  }) => {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 740 });
      await page.goto('/data/json');
      await page.getByRole('button', { name: 'Settings' }).click();
      const drawer = page.locator('.json-drawer');
      await expect(drawer).toBeVisible();
      const drawerBox = await box(drawer);
      const barBox = await box(page.locator('.json-bottom'));
      expect(Math.abs(drawerBox.bottom - barBox.top)).toBeLessThanOrEqual(1);
      await expect(siteBar(page)).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Escape');
      await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused();
    }
  });

  test('the actions of Organize PDF open over the site’s bar, focus kept inside', async ({
    page,
  }) => {
    await page.goto('/pdf/organize');
    await tryExample(page);
    const actions = page.getByRole('button', { name: 'Actions' });
    await actions.click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeInViewport();
    // Modal: the page behind, its bottom bars included, cannot be reached.
    expect((await box(sheet)).bottom).toBeCloseTo(page.viewportSize()?.height ?? 0, 0);
    await expect(siteBar(page).getByRole('link', { name: 'Home' })).not.toBeFocused();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(actions).toBeFocused();
  });

  test('the families open from a tool page, above the site’s bar, in light and dark', async ({
    page,
  }) => {
    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto('/everyday/qr-code');
      const tools = siteBar(page).getByRole('button', { name: 'Tools' });
      await tools.click();
      const sheet = page.getByRole('dialog', { name: 'Tools' });
      const docked = sheet.getByRole('navigation', { name: 'Quick access' });
      await expect(docked).toBeInViewport({ ratio: 1 });
      const cards = await box(sheet.getByRole('list'));
      expect(cards.bottom).toBeLessThanOrEqual((await box(docked)).top);
      // Tab stays in the window: sheet and docked bar.
      for (let step = 0; step < 25; step += 1) {
        await page.keyboard.press('Tab');
      }
      await expect(sheet.locator(':focus')).toHaveCount(1);
      await page.keyboard.press('Escape');
      await expect(tools).toBeFocused();
    }
  });

  test('a tool button named like a button of the site’s bar shows only its icon', async ({
    page,
  }) => {
    const cases = [
      { path: '/pdf/edit', bar: '.ed-phone-bar', name: 'Tools', main: 'Save', load: true },
      {
        path: '/images/optimize',
        bar: '.img-bottom',
        name: 'Settings',
        main: 'Download',
        load: true,
      },
      { path: '/data/json', bar: '.json-bottom', name: 'Settings', main: 'Save', load: false },
    ];
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 740 });
      for (const tool of cases) {
        await page.goto(tool.path);
        if (tool.load) {
          await tryExample(page);
        }
        const where = `${tool.path} at ${String(width)} px`;
        const bar = page.locator(tool.bar);
        // Its name is still read out, from a label that is not shown.
        const button = bar.getByRole('button', { name: tool.name, exact: true });
        await expect(button, where).toBeVisible();
        await expect(button.getByText(tool.name, { exact: true }), where).not.toBeInViewport();
        const found = await button.boundingBox();
        expect(found?.width, where).toBeCloseTo(44, 0);
        expect(found?.height, where).toBeGreaterThanOrEqual(44);
        // The main button takes the room left.
        const main = await bar.getByRole('button', { name: tool.main, exact: true }).boundingBox();
        expect(main?.width ?? 0, where).toBeGreaterThan(width - 44 - 80);
        // The focus ring shows on the icon alone.
        await button.focus();
        await expect(button, where).toBeFocused();
      }
    }
  });
});
