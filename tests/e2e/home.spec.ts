import { expect, test, type Page } from '@playwright/test';

import { useMockupFavorites } from './fixtures/mockupFavorites';

/** Ctrl K works once the page is drawn: before that, React has not set its listener. */
async function openHome(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

test('home page asks what to do with a file', async ({ page }) => {
  await page.goto('/');

  await expect(
    page.getByRole('heading', { level: 1, name: 'Qu’est-ce qu’on fait de ce fichier ?' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /Dépose un fichier/ })).toBeVisible();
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

test('favourites show the day each tool was last used', async ({ page }) => {
  await useMockupFavorites(page);
  await page.goto('/');
  const favorites = page.getByRole('complementary', { name: 'Tes favoris' });

  await expect(favorites.getByRole('listitem')).toHaveText([
    /Réorganiser PDF\s*hier/,
    /Optimiser et convertir\s*lundi/,
    /QR codes\s*28\/11/,
    /Atelier JSON\s*27\/11/,
    /Convertisseur de dates\s*25\/11/,
  ]);
  // Only the built tool is a link; the others are not there yet.
  await expect(favorites.getByRole('link')).toHaveText([/Réorganiser PDF/]);
});

test('a tile opens its tool without reloading the page', async ({ page }) => {
  await page.goto('/');
  const pdf = page.getByRole('region', { name: 'PDF' });

  await pdf.getByRole('link', { name: 'Réorganiser PDF' }).click();

  await expect(page).toHaveURL(/\/pdf\/organiser$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Réorganiser PDF' })).toBeVisible();
});

test('a PDF dropped on the home page opens in the PDF organiser', async ({ page }) => {
  await page.goto('/');

  await page.getByTestId('hero-file-input').setInputFiles('public/exemples/exemple.pdf');

  await expect(page).toHaveURL(/\/pdf\/organiser$/);
  await expect(page.getByText('1 fichier ajouté.')).toBeVisible();
});

test('the "see all" tile stays the last tile of its family at every width', async ({ page }) => {
  await page.goto('/');
  const tiles = page.getByRole('region', { name: 'PDF' }).getByRole('link');

  await expect(tiles.last()).toHaveText('+8Voir les 13 outils PDF →');
  const boxes = await Promise.all((await tiles.all()).map((tile) => tile.boundingBox()));
  const last = boxes.at(-1);
  for (const box of boxes.slice(0, -1)) {
    // Every other tile comes before: on an earlier row, or further left on the same row.
    expect((box?.y ?? 0) < (last?.y ?? 0) || (box?.x ?? 0) < (last?.x ?? 0)).toBe(true);
  }
});

test('the theme button switches to dark and the choice survives a reload', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Passer en mode sombre' }).click();
  await page.reload();

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Passer en mode clair' })).toBeVisible();
});

test('the search palette reaches every tool, by name or by a former page name', async ({
  page,
}) => {
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Chercher un outil ou un format' });

  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Chercher un outil' });
  const field = dialog.getByRole('combobox', { name: 'Chercher un outil' });
  await expect(field).toBeFocused();

  await field.fill('gitignore');
  await expect(dialog.getByRole('option')).toHaveText([/Générateur de \.gitignore\s*bientôt/]);

  await field.fill('jpg to webp');
  await expect(dialog.getByRole('option', { name: /Optimiser et convertir/ })).toBeVisible();

  await field.fill('xyz');
  await expect(dialog.getByText('Aucun outil ne correspond à « xyz ».')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('Ctrl K, the arrows and Enter open a tool from the palette', async ({ page }) => {
  await openHome(page);

  await page.keyboard.press('Control+k');
  const field = page.getByRole('combobox', { name: 'Chercher un outil' });
  await field.fill('pdf');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('option', { selected: true })).toHaveText(/Réorganiser PDF/);
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(/\/pdf\/organiser$/);
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: 'Réorganiser PDF' })).toBeVisible();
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

test('"see all" opens the page of the family', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('link', { name: '+8 Voir les 13 outils PDF →' }).click();

  await expect(page).toHaveURL(/\/pdf$/);
  await expect(page.getByRole('heading', { level: 1, name: 'PDF' })).toBeVisible();
  await expect(page.getByText('Signer un PDF')).toBeVisible();
  await expect(page).toHaveTitle('PDF – zap');
});

test('a family page opens from its address', async ({ page }) => {
  await page.goto('/donnees');

  await expect(page.getByRole('heading', { level: 1, name: 'Données' })).toBeVisible();
  await expect(page.getByText('6 outils')).toBeVisible();
});

test('the star of a tile adds the tool to the favourites', async ({ page }) => {
  await page.goto('/');
  const pdf = page.getByRole('region', { name: 'PDF' });
  const star = pdf.getByRole('button', { name: 'Ajouter Réorganiser PDF aux favoris' });

  // Always shown, not only on hover (D-033).
  await expect(star).toBeVisible();
  await star.click();

  const favorites = page.getByRole('complementary', { name: 'Tes favoris' });
  await expect(favorites.getByRole('link', { name: /Réorganiser PDF/ })).toBeVisible();
});
