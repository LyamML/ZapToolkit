import { readFile } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

import { qrImage } from './fixtures/qrImages';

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

/**
 * A fake camera: getUserMedia hands out a canvas stream and counts its calls; every track
 * given is kept, so the test can check it was stopped.
 */
async function fakeCamera(page: Page): Promise<void> {
  // Written as page code: the end-to-end tests are typed without the DOM library.
  await page.addInitScript({
    content: `
      const record = { calls: 0, tracks: [] };
      Object.defineProperty(window, '__camera', { value: record });
      const devices = {
        getUserMedia: () => {
          record.calls += 1;
          const canvas = document.createElement('canvas');
          canvas.width = 320;
          canvas.height = 240;
          canvas.getContext('2d').fillRect(0, 0, 320, 240);
          const stream = canvas.captureStream(10);
          record.tracks.push(...stream.getTracks());
          return Promise.resolve(stream);
        },
      };
      Object.defineProperty(navigator, 'mediaDevices', { value: devices, configurable: true });
    `,
  });
}

/** How many times the page asked for the camera, and the state of each track given. */
function camera(page: Page): Promise<{ calls: number; states: string[] }> {
  return page.evaluate<{ calls: number; states: string[] }>(
    '({ calls: window.__camera.calls, states: window.__camera.tracks.map((track) => track.readyState) })',
  );
}

async function readImage(page: Page, name: string, buffer: Buffer): Promise<void> {
  await page
    .locator('.qr-tool input[type="file"]')
    .last()
    .setInputFiles({ name, mimeType: 'image/png', buffer });
}

test('create a Wi-Fi code, then save it as PNG and as SVG, all in the browser', async ({
  page,
  baseURL,
  isMobile,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/everyday/qr-code/wifi');
  await expect(page.getByRole('heading', { level: 1, name: 'QR codes' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Content type' })).toHaveValue('wifi');

  await page.getByLabel('Network name').fill('Maison');
  await page.getByLabel('Password', { exact: true }).fill('motdepasse');
  await expect(
    page.getByRole('img', { name: 'QR code of the Wi-Fi network Maison' }),
  ).toBeVisible();
  await expect(page.getByText('Read successfully')).toBeVisible();

  const png = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download as PNG' }).click();
  const pngFile = await png;
  expect(pngFile.suggestedFilename()).toBe('qr-code-wifi.png');
  const pngBytes = await readFile(await pngFile.path());
  expect([...pngBytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);

  const svg = page.waitForEvent('download');
  if (isMobile) {
    // On a phone, SVG is behind "···" in the bar below (D-047).
    await page.getByRole('button', { name: 'More options' }).click();
  }
  await page.getByRole('button', { name: 'As SVG' }).click();
  const svgFile = await svg;
  expect(svgFile.suggestedFilename()).toBe('qr-code-wifi.svg');
  const svgText = await readFile(await svgFile.path(), 'utf8');
  expect(svgText).toContain('<svg');
  expect(svgText).not.toContain('<script');

  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('read an image holding one code, then one holding three', async ({
  page,
  baseURL,
  isMobile,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/everyday/qr-code/scan');
  await expect(page.getByRole('radio', { name: 'Read' })).toBeChecked();

  await readImage(
    page,
    'ticket.png',
    qrImage(400, 400, [{ text: 'https://exemple.fr/billet', x: 60, y: 60, scale: 8 }]),
  );
  await expect(page.getByText('ticket.png')).toBeVisible();
  if (!isMobile) {
    await expect(page.getByText('Code found and read')).toBeVisible();
  }
  const open = page.getByRole('link', { name: 'Open the link' });
  await expect(open).toHaveAttribute('href', 'https://exemple.fr/billet');
  await expect(open).toHaveAttribute('rel', 'noopener noreferrer');

  await readImage(
    page,
    'salle.png',
    qrImage(900, 320, [
      { text: 'https://a.exemple.fr', x: 20, y: 40, scale: 7 },
      { text: 'WIFI:S:Salle;T:WPA;P:12345678;;', x: 320, y: 40, scale: 7 },
      { text: 'Salle B', x: 640, y: 40, scale: 7 },
    ]),
  );
  await expect(page.getByRole('heading', { name: '3 codes found' })).toBeVisible();
  await expect(page.locator('.qr-code-list > li')).toHaveCount(3);
  await expect(page.getByText('Network Salle, WPA')).toBeVisible();

  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('a javascript: link read from a code is shown as text, never as a link', async ({ page }) => {
  let dialogs = 0;
  page.on('dialog', (dialog) => {
    dialogs += 1;
    void dialog.dismiss();
  });
  await page.goto('/everyday/qr-code/scan');

  await readImage(
    page,
    'piege.png',
    qrImage(400, 400, [{ text: 'javascript:alert(1)', x: 60, y: 60, scale: 8 }]),
  );

  await expect(page.getByText('Zap does not open this kind of link.')).toBeVisible();
  await expect(page.getByText('javascript:alert(1)').first()).toBeVisible();
  await expect(page.locator('.qr-tool a[href^="javascript:"]')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Open the link' })).toHaveCount(0);
  expect(dialogs).toBe(0);
});

test('the site lets only itself use the camera, and nothing else', async ({ page }) => {
  const response = await page.goto('/everyday/qr-code');

  expect(response?.headers()['permissions-policy']).toBe(
    'camera=(self), microphone=(), geolocation=(), payment=(), usb=()',
  );
});

test('no address of the tool asks for the camera on arrival', async ({ page }) => {
  await fakeCamera(page);
  for (const path of [
    '/everyday/qr-code',
    '/everyday/qr-code/wifi',
    '/everyday/qr-code/contact',
    '/everyday/qr-code/scan',
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: 'QR codes' })).toBeVisible();
    expect((await camera(page)).calls).toBe(0);
  }
});

test('the camera stops when going back to Create, and when leaving the page', async ({
  page,
  isMobile,
}) => {
  const violations = watchPolicy(page);
  await fakeCamera(page);
  await page.goto('/everyday/qr-code/scan');

  await page.getByRole('button', { name: 'Use the camera' }).click();
  await expect(page.getByRole('button', { name: 'Stop the camera' })).toBeVisible();
  expect(await camera(page)).toEqual({ calls: 1, states: ['live'] });

  await page.getByText('Create', { exact: true }).click();
  await expect.poll(async () => (await camera(page)).states).toEqual(['ended']);

  await page.getByText('Read', { exact: true }).click();
  await page.getByRole('button', { name: 'Use the camera' }).click();
  await expect(page.getByRole('button', { name: 'Stop the camera' })).toBeVisible();
  expect((await camera(page)).states).toEqual(['ended', 'live']);

  // Leave by the sidebar, or by the logo of the top bar on a phone (D-049): the band no
  // longer carries a breadcrumb.
  const home = isMobile
    ? page.getByRole('banner').getByRole('link', { name: 'zap, home' })
    : page
        .getByRole('complementary', { name: 'Sidebar' })
        .getByRole('navigation', { name: 'Main' })
        .getByRole('link', { name: 'Home' });
  await home.click();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(async () => (await camera(page)).states).toEqual(['ended', 'ended']);
  expect(violations).toEqual([]);
});

test('on a computer, the settings panel scrolls alone: the code and the exports stay', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The phone layout has a drawer instead.');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/everyday/qr-code/contact');
  const png = page.getByRole('button', { name: 'Download as PNG' });
  await expect(png).toBeInViewport();

  await page.getByRole('button', { name: 'Add a logo' }).scrollIntoViewIfNeeded();

  await expect(page.getByRole('button', { name: 'Add a logo' })).toBeInViewport();
  await expect(png).toBeInViewport();
  await expect(page.getByRole('combobox', { name: 'Content type' })).not.toBeInViewport();
  expect(await page.evaluate<number>('window.scrollY')).toBe(0);
});

test('on a phone, the code comes first and the settings sit in a drawer', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The computer layout has a side panel instead.');
  await page.goto('/everyday/qr-code');
  const drawer = page.getByRole('region', { name: 'Content and appearance' });

  await expect(page.getByRole('img', { name: 'QR code: https://lyamml.fr' })).toBeInViewport();
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button', { name: 'Close' }).click();
  await expect(drawer).toBeHidden();
  await page.getByRole('button', { name: 'Edit' }).click();
  await expect(drawer).toBeVisible();
});
