import type { Page } from '@playwright/test';

/** The day the home page mock-up shows: Friday 4 December 2026. */
export const MOCKUP_TODAY = new Date('2026-12-04T10:00:00');

/** The five favourites of the mock-up (D-031), from the most recent. */
const FAVORITES = [
  ['pdf-organizer', '2026-12-03'],
  ['image-optimizer', '2026-11-30'],
  ['qr-codes', '2026-11-28'],
  ['json-workshop', '2026-11-27'],
  ['date-converter', '2026-11-25'],
] as const;

/** Freezes the clock on the mock-up's day and stores its favourites before the page loads. */
export async function useMockupFavorites(page: Page): Promise<void> {
  await page.clock.setFixedTime(MOCKUP_TODAY);
  const stored = FAVORITES.map(([tool, day]) => ({
    tool,
    date: new Date(`${day}T09:00:00`).toISOString(),
  }));
  await page.addInitScript((value) => {
    // Runs in the page; this file is type-checked without the DOM library.
    const page = globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } };
    page.localStorage.setItem('zap.favorites', value);
  }, JSON.stringify(stored));
}
