import { RedactError } from './RedactError';
import { checkPlan, REDACT_LIMITS, touchedPages, type RedactZone } from './RedactionPlan';

const zone = (page: number, x0 = 10, y0 = 10, x1 = 20, y1 = 20): RedactZone => ({
  page,
  rect: { x0, y0, x1, y1 },
});

function codeOf(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    return error instanceof RedactError ? error.code : 'other';
  }
  return undefined;
}

describe('RedactionPlan', () => {
  it('lists the touched pages once, in order', () => {
    expect(touchedPages([zone(3), zone(0), zone(3)])).toEqual([0, 3]);
  });

  it('accepts a plan within the limits', () => {
    expect(
      codeOf(() => {
        checkPlan({ zones: [zone(0)], queries: [] }, 2);
      }),
    ).toBeUndefined();
  });

  it('refuses a plan without zones', () => {
    expect(
      codeOf(() => {
        checkPlan({ zones: [], queries: [] }, 2);
      }),
    ).toBe('nothing-to-redact');
  });

  it('refuses more than 100 touched pages in one pass (E4)', () => {
    const zones = Array.from({ length: REDACT_LIMITS.touchedPages + 1 }, (_, page) => zone(page));
    expect(
      codeOf(() => {
        checkPlan({ zones, queries: [] }, 500);
      }),
    ).toBe('too-many-pages');
    expect(
      codeOf(() => {
        checkPlan({ zones: zones.slice(1), queries: [] }, 500);
      }),
    ).toBeUndefined();
  });

  it.each([
    ['outside the document', zone(2)],
    ['on a page that is not a whole number', zone(0.5)],
    ['flat', zone(0, 10, 10, 10, 20)],
    ['not finite', zone(0, 10, 10, Number.NaN, 20)],
  ])('refuses a zone %s', (_, bad) => {
    expect(
      codeOf(() => {
        checkPlan({ zones: [bad], queries: [] }, 2);
      }),
    ).toBe('invalid-plan');
  });

  it('refuses more than 500 zones on a page', () => {
    const zones = Array.from({ length: REDACT_LIMITS.zonesPerPage + 1 }, () => zone(0));
    expect(
      codeOf(() => {
        checkPlan({ zones, queries: [] }, 1);
      }),
    ).toBe('invalid-plan');
  });

  it('refuses a search longer than 200 characters', () => {
    const query = { text: 'a'.repeat(201), matchCase: false, keptPages: [] };
    expect(
      codeOf(() => {
        checkPlan({ zones: [zone(0)], queries: [query] }, 1);
      }),
    ).toBe('invalid-plan');
  });
});
