import { ContactContent } from './ContactContent';
import { EmailContent } from './EmailContent';
import { EventContent } from './EventContent';
import { PhoneContent } from './PhoneContent';
import type { QrContent } from './QrContent';
import type { QrMatrix } from './QrMatrix';
import type { RgbaImage } from './RgbaImage';
import { SmsContent } from './SmsContent';
import { TextContent } from './TextContent';
import { WifiContent } from './WifiContent';

/** One content of each model, with the characters that need escaping. */
export const SAMPLE_CONTENTS: readonly QrContent[] = [
  new TextContent({ text: 'Bonjour, ça va ? 😀\nDeuxième ligne' }),
  new WifiContent({ ssid: 'Café;Wi-Fi', security: 'WPA', password: 'p:a;s,s"\\w', hidden: true }),
  new ContactContent({
    firstName: 'Léa',
    lastName: 'Martin',
    organization: 'Zap; SARL',
    title: 'Dév',
    mobilePhone: '+33612345678',
    email: 'lea@exemple.fr',
    website: 'https://exemple.fr',
    address: '1 rue X\n75002 Paris',
    note: 'a,b;c\\d',
  }),
  // MeCard has no phone types: a single number reads back as the mobile one.
  new ContactContent({ lastName: 'Martin', firstName: 'Léa', mobilePhone: '0123' }, 'mecard'),
  new EmailContent({ address: 'lea@exemple.fr', subject: 'Salut & café ?', body: 'L1\nL2' }),
  new SmsContent({ number: '+33612345678', message: 'Rdv 10:30 ?' }),
  new PhoneContent({ number: '+33123456789' }),
  new EventContent({
    title: 'Pot, salle 2',
    start: new Date(Date.UTC(2026, 11, 5, 17, 0, 0)),
    end: new Date(Date.UTC(2026, 11, 5, 19, 0, 0)),
    location: 'Paris; 2e',
    description: 'é'.repeat(60),
  }),
];

/**
 * Test helper: draws a matrix as black modules on white, with a quiet zone, the way a
 * canvas would (the real rasteriser lives in the presentation layer).
 */
export function renderMatrix(
  matrix: QrMatrix,
  options: { scale?: number; margin?: number } = {},
): RgbaImage {
  const scale = options.scale ?? 4;
  const margin = options.margin ?? 4;
  const side = (matrix.size + 2 * margin) * scale;
  const data = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      if (matrix.isDark(Math.floor(x / scale) - margin, Math.floor(y / scale) - margin)) {
        const offset = (y * side + x) * 4;
        data[offset] = 0;
        data[offset + 1] = 0;
        data[offset + 2] = 0;
      }
    }
  }
  return { width: side, height: side, data };
}

/** Test helper: lays images out on a white sheet, each at its top-left position. */
export function composeImages(
  width: number,
  height: number,
  placed: readonly { image: RgbaImage; x: number; y: number }[],
): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const { image, x, y } of placed) {
    for (let row = 0; row < image.height; row += 1) {
      const from = row * image.width * 4;
      data.set(image.data.subarray(from, from + image.width * 4), ((y + row) * width + x) * 4);
    }
  }
  return { width, height, data };
}
