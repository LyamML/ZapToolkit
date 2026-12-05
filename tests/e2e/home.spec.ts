import { expect, test, type Locator, type Page } from '@playwright/test';

import { useMockupFavorites } from './fixtures/mockupFavorites';

/** Ctrl K works once the page is drawn: before that, React has not set its listener. */
async function openHome(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

/** The sidebar, shown first when it is a drawer (phone). */
async function sidebar(page: Page): Promise<Locator> {
  const menu = page.getByRole('button', { name: 'Afficher la barre latérale' });
  if (await menu.isVisible()) {
    await menu.click();
  }
  const bar = page.getByRole('complementary', { name: 'Barre latérale' });
  await expect(bar).toBeVisible();
  return bar;
}

test('home page asks what to do with a file', async ({ page }) => {
  await page.goto('/');

  await expect(
    page.getByRole('heading', { level: 1, name: 'Qu’est-ce qu’on fait de ce fichier ?' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /Dépose n’importe quel fichier/ })).toBeVisible();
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
  const favorites = page.getByRole('region', { name: 'Tes favoris' });

  await expect(favorites.getByRole('listitem')).toHaveText([
    /Réorganiser PDF/,
    /Optimiser et convertir/,
    /QR codes/,
    /Atelier JSON/,
    /Convertisseur de dates/,
  ]);
  await expect(favorites.getByRole('link', { name: /Réorganiser PDF/ })).toBeVisible();
  await expect(favorites.getByRole('link', { name: 'Les 5 →' })).toHaveAttribute(
    'href',
    '/favoris',
  );
});

test('a PDF dropped on the home page opens in the PDF organiser, then shows in the recent files', async ({
  page,
}) => {
  await page.goto('/');

  await page.getByTestId('hero-file-input').setInputFiles('public/exemples/exemple.pdf');

  await expect(page).toHaveURL(/\/pdf\/organiser$/);
  await expect(page.getByText('1 fichier ajouté.')).toBeVisible();

  await page.goBack();
  const recent = page.getByRole('region', { name: 'Fichiers récents' });
  await expect(recent.getByRole('link', { name: /exemple\.pdf/ })).toHaveAttribute(
    'href',
    '/pdf/organiser',
  );
});

test('a quick access card opens its tool without reloading the page', async ({ page }) => {
  await openHome(page);
  await page.evaluate(() => {
    (globalThis as unknown as { marker: boolean }).marker = true;
  });

  await page
    .getByRole('region', { name: 'Accès rapide' })
    .getByRole('link', { name: 'Réorganiser PDF' })
    .click();

  await expect(page).toHaveURL(/\/pdf\/organiser$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Réorganiser PDF' })).toBeVisible();
  expect(await page.evaluate(() => (globalThis as unknown as { marker?: boolean }).marker)).toBe(
    true,
  );
});

test('a family card opens the page of the family', async ({ page }) => {
  await page.goto('/');

  await page
    .getByRole('region', { name: 'Les 145 outils, par famille' })
    .getByRole('link', { name: /PDF/ })
    .click();

  await expect(page).toHaveURL(/\/pdf$/);
  await expect(page.getByRole('heading', { level: 1, name: 'PDF' })).toBeVisible();
  await expect(page.getByRole('main').getByText('Signer un PDF')).toBeVisible();
  await expect(page).toHaveTitle('PDF – zap');
});

test('a family page opens from its address, with a trail back home', async ({ page }) => {
  await page.goto('/donnees');

  await expect(page.getByRole('heading', { level: 1, name: 'Données' })).toBeVisible();
  await expect(page.getByRole('main').getByText('6 outils')).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Fil d’Ariane' })
    .getByRole('link', { name: 'Accueil' })
    .click();
  await expect(page).toHaveURL(/\/$/);
});

test('the sidebar leads to a family and unfolds its first tools', async ({ page }) => {
  await openHome(page);
  const bar = await sidebar(page);

  await bar.getByRole('link', { name: /^Images/ }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Images' })).toBeVisible();
  const reopened = await sidebar(page);
  await expect(reopened.getByRole('button', { name: 'Replier Images' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(reopened.getByRole('link', { name: 'Les 22 outils Images →' })).toBeVisible();
});

test('on a phone, the sidebar is a drawer that closes once a page is chosen', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The drawer only exists on narrow screens.');
  await openHome(page);
  const bar = page.getByRole('complementary', { name: 'Barre latérale' });
  await expect(bar).toBeHidden();

  await (await sidebar(page)).getByRole('link', { name: 'Paramètres' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Paramètres' })).toBeVisible();
  await expect(bar).toBeHidden();
});

test('a folded sidebar stays folded after a reload', async ({ page, isMobile }) => {
  test.skip(isMobile, 'On a phone the sidebar is a drawer, never folded.');
  await openHome(page);

  await page.getByRole('button', { name: 'Replier la barre latérale' }).click();
  await expect(page.getByRole('complementary', { name: 'Barre latérale' })).toBeHidden();
  await page.reload();

  await expect(page.getByRole('complementary', { name: 'Barre latérale' })).toBeHidden();
  await page.getByRole('button', { name: 'Afficher la barre latérale' }).click();
  await expect(page.getByRole('complementary', { name: 'Barre latérale' })).toBeVisible();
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
  await openHome(page);
  const trigger = (await sidebar(page)).getByRole('button', { name: /Chercher un outil/ });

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

test('the star of a tile adds the tool to the favourites of the home page', async ({ page }) => {
  await page.goto('/pdf');
  const star = page.getByRole('button', { name: 'Ajouter Réorganiser PDF aux favoris' });

  // Always shown, not only on hover (D-033).
  await expect(star).toBeVisible();
  await star.click();
  await page
    .getByRole('navigation', { name: 'Fil d’Ariane' })
    .getByRole('link', { name: 'Accueil' })
    .click();

  const favorites = page.getByRole('region', { name: 'Tes favoris' });
  await expect(favorites.getByRole('link', { name: /Réorganiser PDF/ })).toBeVisible();
});

test('turning the recent files off removes them from the home page, after a reload too', async ({
  page,
}) => {
  await page.goto('/parametres');

  const recentFiles = page.getByRole('switch', { name: 'Fichiers récents', exact: true });
  await recentFiles.click();
  await expect(recentFiles).toHaveAttribute('aria-checked', 'false');
  await page.reload();
  await expect(page.getByRole('switch', { name: 'Fichiers récents', exact: true })).toHaveAttribute(
    'aria-checked',
    'false',
  );

  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Tes favoris' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Fichiers récents' })).toHaveCount(0);
});
