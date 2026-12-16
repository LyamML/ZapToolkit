import { readFile } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

interface Measures {
  readonly width: number;
  readonly height: number;
  readonly across: number;
  readonly down: number;
}

/** Size of a JPEG, and how far apart its two halves are once one is turned over (0 to 255). */
async function measure(page: Page, jpeg: Buffer): Promise<Measures> {
  // A script in a string: the types of the browser are not those of the tests.
  return page.evaluate<Measures>(`(async () => {
    const bytes = Uint8Array.from(atob('${jpeg.toString('base64')}'), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
    const { width, height } = bitmap;
    const drawing = new OffscreenCanvas(width, height).getContext('2d');
    drawing.drawImage(bitmap, 0, 0);
    const { data } = drawing.getImageData(0, 0, width, height);
    const red = (x, y) => data[(y * width + x) * 4];
    let across = 0;
    let down = 0;
    let count = 0;
    for (let y = 0; y < height; y += 7) {
      for (let x = 0; x < width; x += 7) {
        across += Math.abs(red(x, y) - red(width - 1 - x, y));
        down += Math.abs(red(x, y) - red(x, height - 1 - y));
        count += 1;
      }
    }
    return { width, height, across: across / count, down: down / count };
  })()`);
}

async function download(page: Page): Promise<{ name: string; bytes: Buffer }> {
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const file = await downloading;
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

test.use({ locale: 'en-US' });

test.beforeEach(async ({ page }) => {
  await page.goto('/images/symmetry');
  await page.getByTestId('symmetry-file-input').setInputFiles('public/exemples/photo.jpg');
});

test('slides the line, then downloads an image whose sides mirror each other', async ({ page }) => {
  const slider = page.getByRole('slider', { name: 'Position of the vertical line' });
  await expect(slider).toHaveAttribute('aria-valuenow', '50');

  const whole = await download(page);
  expect(whole.name).toBe('photo-mirror.jpg');
  const first = await measure(page, whole.bytes);
  expect(first).toMatchObject({ width: 2400, height: 1800 });
  expect(first.across).toBeLessThan(3);
  expect(first.down).toBeGreaterThan(20);

  const frame = await page.getByRole('group', { name: 'Preview of the symmetry' }).boundingBox();
  const handle = await slider.boundingBox();
  if (frame === null || handle === null) {
    throw new Error('The preview is not on screen');
  }
  const y = handle.y + handle.height / 2;
  await page.mouse.move(handle.x + handle.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(frame.x + frame.width * 0.3, y, { steps: 4 });
  await page.mouse.up();
  await expect(slider).toHaveAttribute('aria-valuenow', '30');

  await page.getByText('Crop to a perfect symmetry').click();
  const cropped = await measure(page, (await download(page)).bytes);
  expect(Math.abs(cropped.width - 1440)).toBeLessThanOrEqual(10);
  expect(cropped.height).toBe(1800);
  expect(cropped.across).toBeLessThan(3);
});

test('mirrors in both directions', async ({ page }) => {
  await page.getByText('Both', { exact: true }).click();
  await expect(page.getByRole('slider')).toHaveCount(2);

  const both = await measure(page, (await download(page)).bytes);
  expect(both.across).toBeLessThan(3);
  expect(both.down).toBeLessThan(3);
});
