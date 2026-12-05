import { readFile, writeFile } from 'node:fs/promises';

import { unzipSync } from 'fflate';
import { expect, test, type Download, type Page } from '@playwright/test';

import { qrImage } from './fixtures/qrImages';

const EXAMPLE = 'public/exemples/photo.jpg';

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

/** The WebAssembly files the page or its worker asked for. */
function watchWasm(page: Page): string[] {
  const wasm: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.endsWith('.wasm')) {
      wasm.push(request.url());
    }
  });
  return wasm;
}

function watchPolicy(page: Page): string[] {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(message.text())) {
      violations.push(message.text());
    }
  });
  return violations;
}

async function upload(page: Page, files: { name: string; mimeType: string; buffer: Buffer }[]) {
  await page.getByTestId('image-file-input').setInputFiles(files);
}

async function examplePhoto(): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
  return { name: 'plage-ete.jpg', mimeType: 'image/jpeg', buffer: await readFile(EXAMPLE) };
}

/** Waits for the result, then saves it: "Download the image", or "Download" on a phone. */
async function saveImage(page: Page, isMobile: boolean): Promise<Download> {
  const button = page.getByRole('button', {
    name: isMobile ? 'Download' : 'Download the image',
    exact: true,
  });
  await expect(button).toBeEnabled({ timeout: 30_000 });
  const downloading = page.waitForEvent('download');
  await button.click();
  return downloading;
}

async function bytesOf(download: Download): Promise<Buffer> {
  return readFile(await download.path());
}

test('converts a JPEG to WebP in the browser, with nothing sent (nominal)', async ({
  page,
  baseURL,
  isMobile,
}) => {
  const network = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  const wasm = watchWasm(page);
  await page.goto('/images/jpg-to-webp');

  await upload(page, [await examplePhoto()]);
  await expect(page.getByRole('group', { name: 'Before and after' })).toBeVisible();
  const download = await saveImage(page, isMobile);

  expect(download.suggestedFilename()).toBe('plage-ete.webp');
  const bytes = await bytesOf(download);
  expect(bytes.subarray(0, 4).toString('latin1')).toBe('RIFF');
  expect(bytes.subarray(8, 12).toString('latin1')).toBe('WEBP');
  // Chromium writes WebP itself: no encoder is downloaded.
  expect(wasm).toEqual([]);
  expect(network).toEqual([]);
  expect(violations).toEqual([]);
});

test('removes the GPS position and the camera of a photo, and loads no WebAssembly for JPEG', async ({
  page,
  isMobile,
}) => {
  const wasm = watchWasm(page);
  const original = await readFile(EXAMPLE);
  expect(original.includes(Buffer.from('Exif\0\0', 'latin1'))).toBe(true);
  await page.goto('/images/optimize');

  await upload(page, [await examplePhoto()]);
  const bytes = await bytesOf(await saveImage(page, isMobile));

  expect(bytes.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
  expect(bytes.includes(Buffer.from('Exif', 'latin1'))).toBe(false);
  expect(bytes.includes(Buffer.from('Zap\0', 'latin1'))).toBe(false);
  expect(wasm).toEqual([]);
});

test('writes AVIF with the WebAssembly encoder served by the site itself (A4)', async ({
  page,
  baseURL,
  isMobile,
}) => {
  test.setTimeout(90_000);
  const network = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  const wasm = watchWasm(page);
  await page.goto('/images/optimize');
  await upload(page, [await examplePhoto()]);
  await expect(page.getByRole('group', { name: 'Before and after' })).toBeVisible();

  await page.getByText('AVIF', { exact: true }).click();
  await expect(page.getByText('AVIF 80%')).toBeVisible({ timeout: 60_000 });
  const download = await saveImage(page, isMobile);

  expect(download.suggestedFilename()).toBe('plage-ete.avif');
  const bytes = await bytesOf(download);
  expect(bytes.subarray(4, 8).toString('latin1')).toBe('ftyp');
  expect(bytes.subarray(8, 12).toString('latin1')).toBe('avif');
  expect(wasm.length).toBeGreaterThan(0);
  for (const url of wasm) {
    expect(url.startsWith(`${baseURL ?? ''}/assets/`)).toBe(true);
  }
  expect(network).toEqual([]);
  expect(violations).toEqual([]);
});

test('optimizes a batch and saves a ZIP of the results (spec § 2.2)', async ({ page }) => {
  await page.goto('/images/optimize-for-web');
  const logo = qrImage(320, 320, []);

  await upload(page, [
    await examplePhoto(),
    { name: 'logo.png', mimeType: 'image/png', buffer: logo },
  ]);
  await page.getByRole('button', { name: 'Optimize 2 images' }).click();
  await expect(page.getByText('2 images optimized', { exact: true })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByRole('status')).toContainText('2 images optimized, ');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download the ZIP' }).click();
  const download = await downloading;

  expect(download.suggestedFilename()).toBe('images.zip');
  const files = unzipSync(new Uint8Array(await bytesOf(download)));
  expect(Object.keys(files).sort()).toEqual(['logo.webp', 'plage-ete.webp']);
  for (const content of Object.values(files)) {
    expect(Buffer.from(content.subarray(8, 12)).toString('latin1')).toBe('WEBP');
  }
});

test('refuses a HEIC photo and says why (E1)', async ({ page }) => {
  await page.goto('/images/optimize');
  const heic = Buffer.from([
    0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63, 0, 0, 0, 0, 0x6d, 0x69, 0x66, 0x31,
    0x68, 0x65, 0x69, 0x63,
  ]);

  await upload(page, [{ name: 'IMG_2041.heic', mimeType: 'image/heic', buffer: heic }]);

  const sentence = '"IMG_2041.heic" is not a JPEG, PNG, WebP, AVIF, GIF, BMP or SVG image.';
  await expect(page.locator('.img-refusals')).toHaveText(sentence);
  await expect(page.getByRole('status')).toHaveText(sentence);
  await expect(page.getByRole('heading', { name: 'Drop images' })).toBeVisible();
});

test('refuses a file over 50 MB before reading it (E2)', async ({ page }, testInfo) => {
  await page.goto('/images/optimize');
  const path = testInfo.outputPath('huge.jpg');
  const huge = Buffer.alloc(50 * 1024 * 1024 + 1);
  huge.set([0xff, 0xd8, 0xff]);
  await writeFile(path, huge);

  await page.getByTestId('image-file-input').setInputFiles(path);

  await expect(page.locator('.img-refusals')).toHaveText('"huge.jpg" is over 50 MB.');
  await expect(page.getByRole('status')).toHaveText('"huge.jpg" is over 50 MB.');
});
