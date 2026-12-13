import { readFile } from 'node:fs/promises';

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

/** Breaches of the policy, errors and dialogs (an `alert` a decoded file would run). */
function watchPage(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' || /Content Security Policy/i.test(message.text())) {
      problems.push(message.text());
    }
  });
  page.on('pageerror', (error) => {
    problems.push(error.message);
  });
  page.on('dialog', (dialog) => {
    problems.push(`dialog: ${dialog.message()}`);
    void dialog.dismiss();
  });
  return problems;
}

function input(page: Page, name: string | RegExp) {
  return page.getByRole('textbox', { name }).first();
}

function output(page: Page, name: string | RegExp) {
  return page.getByRole('textbox', { name }).last();
}

test('encodes the example, follows typing and copies, with nothing sent (nominal)', async ({
  page,
  baseURL,
  isMobile,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  const problems = watchPage(page);
  await page.goto('/developer/encode');
  await expect(page.getByRole('heading', { level: 1, name: 'Encoder ⇄ decoder' })).toBeVisible();
  await expect(output(page, 'Base64')).toHaveValue('Q2Fmw6kgY3LDqG1lIMOgIDIg4oKsIOKckw==');
  await expect(page.getByText('25 bytes → 36 characters')).toBeVisible();

  const address = page.url();
  await input(page, 'Text').fill('Authorization: Basic secret');
  await expect(output(page, 'Base64')).toHaveValue('QXV0aG9yaXphdGlvbjogQmFzaWMgc2VjcmV0');
  expect(page.url()).toBe(address);

  if (!isMobile) {
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe('encode.txt');
    expect(await readFile(await download.path(), 'utf8')).toBe(
      'QXV0aG9yaXphdGlvbjogQmFzaWMgc2VjcmV0',
    );
  }
  const stored = await page.evaluate(() => {
    const store = globalThis as unknown as {
      localStorage: { length: number; key(index: number): string | null };
      sessionStorage: { length: number };
    };
    const keys: string[] = [];
    for (let index = 0; index < store.localStorage.length; index += 1) {
      keys.push(store.localStorage.key(index) ?? '');
    }
    return { keys, session: store.sessionStorage.length };
  });
  expect(stored.session).toBe(0);
  expect(stored.keys.filter((key) => !/theme|locale|sidebar|recent/iu.test(key))).toEqual([]);
  expect(unexpected).toEqual([]);
  expect(problems).toEqual([]);
});

test('decodes by taking the output as input, and Ctrl Z brings the text back (A2)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Keyboard undo');
  await page.goto('/developer/encode/hex');
  await expect(output(page, 'Hexadecimal')).toHaveValue(/^43 61 66 c3 a9/u);
  await page.getByRole('button', { name: 'Swap: decode the result' }).click();
  await expect(input(page, 'Hexadecimal')).toHaveValue(/^43 61 66 c3 a9/u);
  await expect(output(page, 'Text')).toHaveValue('Café crème à 2 € ✓');
  await input(page, 'Hexadecimal').focus();
  await page.keyboard.press('Control+z');
  // The text and its direction come back together: the hex of the example again.
  await expect(input(page, 'Text')).toHaveValue('Café crème à 2 € ✓');
  await expect(page.getByRole('radio', { name: 'Encode' })).toBeChecked();
  await expect(output(page, 'Hexadecimal')).toHaveValue(/^43 61 66 c3 a9/u);
});

test('keeps the options of a coding on one line beside an open sidebar (§ 3)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Wide screen only');
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const path of ['/developer/encode/hex', '/developer/encode/url']) {
    await page.goto(path);
    await expect(page.getByRole('navigation').first()).toBeVisible();
    const bar = page.locator('.enc-bar');
    await expect(bar.locator('.enc-choice')).toBeVisible();
    // Written as page code: the end-to-end tests are typed without the DOM library.
    const middles = await bar.evaluate((element) => {
      type Box = { getBoundingClientRect(): { top: number; height: number } };
      const children = (element as unknown as { children: ArrayLike<Box> }).children;
      return Array.from(children, (child) => {
        const rect = child.getBoundingClientRect();
        return rect.top + rect.height / 2;
      });
    });
    expect(Math.max(...middles) - Math.min(...middles), path).toBeLessThanOrEqual(2);
  }
});

test('places a fault and shows it in the input (E2)', async ({ page }) => {
  await page.goto('/developer/encode/url-decode');
  await input(page, 'URL').fill('caf%C3%A9 %zz');
  await expect(page.getByText('“%zz” at position 11 isn’t a valid escape.')).toBeVisible();
  await page.getByRole('button', { name: 'Show in the input' }).click();
  await expect(input(page, 'URL')).toBeFocused();
  const selection = await input(page, 'URL').evaluate((element) => {
    const field = element as unknown as { selectionStart: number; selectionEnd: number };
    return [field.selectionStart, field.selectionEnd];
  });
  expect(selection).toEqual([10, 13]);
});

test('decoded HTML stays text: no element is made (§ 5)', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/developer/encode/html-decode');
  await input(page, 'HTML entities').fill(
    '&lt;img src=x onerror=alert(1)&gt;&lt;script&gt;alert(2)&lt;/script&gt;',
  );
  await expect(output(page, 'Text')).toHaveValue(
    '<img src=x onerror=alert(1)><script>alert(2)</script>',
  );
  await expect(page.locator('.enc-output img, .enc-output script')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('a decoded SVG with scripts is shown as an inert image (§ 5)', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/developer/encode/base64-to-image');
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" onload="alert(1)">' +
    '<script>alert(2)</script><rect width="40" height="20" fill="#ffd500"/></svg>';
  const base64 = Buffer.from(svg).toString('base64');
  await input(page, 'Base64 or data URI').fill(`data:image/svg+xml;base64,${base64}`);
  const image = page.getByRole('img', { name: 'Preview of the decoded image' });
  await expect(image).toHaveAttribute('src', /^blob:/u);
  await expect(page.getByText('40 × 20 px')).toBeVisible();
  await expect(page.locator('.enc-output a')).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(problems).toEqual([]);
});

test('HTML disguised as an image is not previewed (§ 5)', async ({ page }) => {
  await page.goto('/developer/encode/base64-to-image');
  const html = Buffer.from('<html><body onload="alert(1)">hi</body></html>').toString('base64');
  await input(page, 'Base64 or data URI').fill(`data:image/png;base64,${html}`);
  await expect(page.locator('.enc-facts')).toContainText('Unknown type');
  await expect(page.getByRole('img')).toHaveCount(0);
});

test('turns the example image into a data URI (A4)', async ({ page }) => {
  await page.goto('/developer/encode/image-to-base64');
  await page.getByRole('button', { name: 'Try an example' }).first().click();
  await expect(page.getByText('logo-zap.png').first()).toBeVisible();
  await expect(output(page, 'Data URI')).toHaveValue(/^data:image\/png;base64,iVBORw0KGgo/u);
  await expect(page.getByRole('img', { name: 'Preview of logo-zap.png' })).toBeVisible();
});

test('refuses 10 MB of text in binary without freezing (E6)', async ({ page }) => {
  await page.goto('/developer/encode/binary');
  await input(page, 'Text').fill('a'.repeat(6 * 1024 * 1024));
  await expect(page.getByText('The result would be over 50 MB.')).toBeVisible({ timeout: 15_000 });
  // The page still answers.
  await page.getByRole('combobox', { name: 'Format' }).selectOption('hex');
  await expect(page.getByRole('combobox', { name: 'Format' })).toHaveValue('hex');
});

test('on a phone, the settings are a modal drawer and nothing runs past the edge', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Phone layout only');
  await page.goto('/developer/encode/hex');
  await expect(output(page, 'Hexadecimal')).toHaveValue(/^43 61/u);
  const settings = page.getByRole('button', { name: 'Settings' });
  await settings.click();
  const drawer = page.getByRole('dialog', { name: 'Settings' });
  await expect(drawer).toBeVisible();
  for (let press = 0; press < 12; press += 1) {
    await page.keyboard.press('Tab');
    await expect(drawer.locator(':focus')).toHaveCount(1);
  }
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(settings).toBeFocused();

  for (const path of [
    '/developer/encode/hex',
    '/developer/encode/url',
    '/developer/encode/base64-to-image',
  ]) {
    await page.goto(path);
    for (const width of [375, 320]) {
      await page.setViewportSize({ width, height: 700 });
      const pageWidth = await page.evaluate(
        () =>
          (globalThis as unknown as { document: { documentElement: { scrollWidth: number } } })
            .document.documentElement.scrollWidth,
      );
      expect(pageWidth, `${path} at ${String(width)} px`).toBeLessThanOrEqual(width);
    }
  }
  await expect(page.getByRole('button', { name: /^Copy/u })).toBeVisible();
});

test.describe('in French', () => {
  test.use({ locale: 'fr-FR' });

  test('on a phone, nothing runs past the edge at 320 px', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Phone layout only');
    await page.setViewportSize({ width: 320, height: 700 });
    for (const path of [
      '/developer/encode/hex',
      '/developer/encode/url',
      '/developer/encode/image-to-base64',
      '/developer/encode/base64-to-image',
    ]) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const wide = await page.evaluate(() => {
        type Node = {
          className: unknown;
          tagName: string;
          getBoundingClientRect(): { right: number };
        };
        const view = globalThis as unknown as {
          document: {
            documentElement: { scrollWidth: number };
            querySelectorAll(selector: string): ArrayLike<Node>;
          };
        };
        const past = Array.from(view.document.querySelectorAll('main *'))
          .filter((node) => node.getBoundingClientRect().right > 320.5)
          .map((node) => `${node.tagName}.${String(node.className)}`);
        return { width: view.document.documentElement.scrollWidth, past: past.slice(0, 5) };
      });
      expect(wide, path).toEqual({ width: 320, past: [] });
    }
  });
});

test('on a phone, the status line stays above the bar of actions', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Phone layout only');
  await page.goto('/developer/encode');
  const status = page.getByText('25 bytes → 36 characters');
  await expect(status).toBeVisible();
  const line = await status.boundingBox();
  const bar = await page.locator('.json-bottom').boundingBox();
  expect(line).not.toBeNull();
  expect(bar).not.toBeNull();
  if (line !== null && bar !== null) expect(line.y + line.height).toBeLessThanOrEqual(bar.y);
});
