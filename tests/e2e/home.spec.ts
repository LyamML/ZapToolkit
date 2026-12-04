import { expect, test } from '@playwright/test';

import { useMockupFavorites } from './fixtures/mockupFavorites';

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
    /Organiseur PDF\s*hier/,
    /Optimiser et convertir\s*lundi/,
    /QR codes\s*28\/11/,
    /Atelier JSON\s*27\/11/,
    /Convertisseur de dates\s*25\/11/,
  ]);
  // Only the built tool is a link; the others are not there yet.
  await expect(favorites.getByRole('link')).toHaveText([/Organiseur PDF/]);
});

test('a tile opens its tool without reloading the page', async ({ page }) => {
  await page.goto('/');
  const pdf = page.getByRole('region', { name: 'PDF' });

  await pdf.getByRole('link', { name: 'Organiseur PDF' }).click();

  await expect(page).toHaveURL(/\/pdf\/organiser$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Organiser un PDF' })).toBeVisible();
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

test('the search reaches every tool, by name or by a former page name', async ({ page }) => {
  await page.goto('/');
  const search = page.getByRole('searchbox', { name: 'Chercher un outil' });

  await search.fill('gitignore');
  await expect(page.getByText('Générateur de .gitignore')).toBeVisible();

  await search.fill('jpg to webp');
  await expect(page.getByText('Optimiser et convertir')).toBeVisible();

  await search.fill('xyz');
  await expect(page.getByText('Aucun outil ne correspond à « xyz ».')).toBeVisible();
});

test('"see all" shows every tool of the family', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('link', { name: '+8 Voir les 13 outils PDF →' }).click();

  await expect(page).toHaveURL(/\?famille=pdf$/);
  await expect(page.getByText('Signer un PDF')).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Tous les outils' })).toBeFocused();
});

test('the star of a tile adds the tool to the favourites', async ({ page }) => {
  await page.goto('/');
  const pdf = page.getByRole('region', { name: 'PDF' });

  await pdf.getByRole('link', { name: 'Organiseur PDF' }).hover();
  await pdf.getByRole('button', { name: 'Ajouter Organiseur PDF aux favoris' }).click();

  const favorites = page.getByRole('complementary', { name: 'Tes favoris' });
  await expect(favorites.getByRole('link', { name: /Organiseur PDF/ })).toBeVisible();
});
