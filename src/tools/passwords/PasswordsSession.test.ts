import { CryptoRandomSource } from '../../engines/random/CryptoRandomSource';
import { RandomError } from '../../engines/random/RandomError';
import type { RandomSource } from '../../engines/random/RandomSource';
import { ConstantSource } from '../../engines/random/testing';
import { WordList, type WordLanguage } from '../../engines/random/WordList';
import {
  clampInteger,
  COUNT,
  PasswordsSession,
  type PasswordsDeps,
  type PasswordsResult,
} from './PasswordsSession';

/** Small lists of different words per language, to tell them apart. */
const LISTS: Readonly<Record<WordLanguage, WordList>> = {
  en: new WordList('en', ['apple', 'brick', 'cloud', 'drum', 'eagle', 'flute', 'grape', 'house']),
  fr: new WordList('fr', ['arbre', 'bougie', 'canard', 'dalle', 'ecole', 'fusee', 'gare', 'hibou']),
};

interface Loader {
  readonly load: (language: WordLanguage) => Promise<WordList>;
  readonly asked: WordLanguage[];
  /** Resolves (or fails) the oldest request still waiting. */
  settle: (fail?: boolean) => Promise<void>;
}

/** A loader whose answers come when the test says so. */
function manualLoader(): Loader {
  const waiting: {
    language: WordLanguage;
    resolve: (list: WordList) => void;
    reject: () => void;
  }[] = [];
  const asked: WordLanguage[] = [];
  return {
    asked,
    load: (language) =>
      new Promise<WordList>((resolve, reject) => {
        asked.push(language);
        waiting.push({
          language,
          resolve,
          reject: () => {
            reject(new Error('offline'));
          },
        });
      }),
    settle: async (fail = false) => {
      const next = waiting.shift();
      if (next === undefined) throw new Error('nothing to settle');
      if (fail) next.reject();
      else next.resolve(LISTS[next.language]);
      await Promise.resolve();
      await Promise.resolve();
    },
  };
}

function deps(overrides: Partial<PasswordsDeps> = {}): PasswordsDeps {
  return {
    createSource: () => CryptoRandomSource.fromGlobal(),
    loadWordList: (language) => Promise.resolve(LISTS[language]),
    ...overrides,
  };
}

function ready(result: PasswordsResult): Extract<PasswordsResult, { status: 'ready' }> {
  if (result.status !== 'ready') throw new Error(`not ready: ${result.status}`);
  return result;
}

async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

describe('PasswordsSession', () => {
  describe('nominal: a password on arrival', () => {
    it('draws a 16-character password at once, with its strength', () => {
      const session = new PasswordsSession(deps(), 'password', 'fr');
      const result = ready(session.getState().result);
      expect(result.values).toHaveLength(1);
      expect(result.values[0]).toHaveLength(16);
      expect(result.bits).toBeCloseTo(102.8, 1);
      expect(result.level).toBe('very-strong');
      expect(session.getState().draw).toBe(1);
    });

    it('draws again on each change of a setting, and on New', () => {
      const session = new PasswordsSession(deps(), 'password', 'en');
      const listener = vi.fn();
      session.subscribe(listener);
      session.updatePassword({ length: 12 });
      const first = ready(session.getState().result);
      expect(first.values[0]).toHaveLength(12);
      expect(first.level).toBe('fair');
      session.regenerate();
      expect(session.getState().draw).toBe(3);
      expect(listener).toHaveBeenCalled();
    });

    it('leaves out the look-alike characters when asked', () => {
      const session = new PasswordsSession(deps(), 'password', 'en');
      session.updatePassword({ avoidAmbiguous: true, length: 128 });
      expect(ready(session.getState().result).values[0]).not.toMatch(/[Il1O0]/u);
    });

    it('stops listening once unsubscribed', () => {
      const session = new PasswordsSession(deps(), 'password', 'en');
      const listener = vi.fn();
      session.subscribe(listener)();
      session.regenerate();
      expect(listener).not.toHaveBeenCalled();
    });
  });

  describe('A1, E5: settings brought within bounds', () => {
    it.each([
      [0, 4],
      [500, 128],
      [Number.NaN, 4],
      [12.4, 12],
    ])('a length of %s becomes %s', (length, kept) => {
      const session = new PasswordsSession(deps(), 'password', 'en');
      session.updatePassword({ length });
      expect(session.getState().password.length).toBe(kept);
    });

    it('brings the words, the digits and the count within bounds too', () => {
      const session = new PasswordsSession(deps(), 'pin', 'en');
      session.updatePassphrase({ words: 40 });
      session.updatePin({ digits: 1 });
      session.setCount(0);
      expect(session.getState().passphrase.words).toBe(12);
      expect(session.getState().pin.digits).toBe(4);
      expect(session.getState().count).toBe(COUNT.min);
      session.setCount(99);
      expect(session.getState().count).toBe(COUNT.max);
    });

    it('clampInteger rounds and bounds', () => {
      expect(clampInteger(Infinity, { min: 1, max: 5 })).toBe(1);
      expect(clampInteger(3.6, { min: 1, max: 5 })).toBe(4);
    });

    it('keeps only symbols in the symbols field, and printable characters in the exclusions', () => {
      const session = new PasswordsSession(deps(), 'password', 'en');
      session.updatePassword({ symbols: '!a #!​?', exclude: 'ab\tb' });
      expect(session.getState().password.symbols).toBe('!#?');
      expect(session.getState().password.exclude).toBe('ab');
    });
  });

  describe('E3: no character left', () => {
    it('shows the issue and draws nothing when every symbol is gone', () => {
      const session = new PasswordsSession(deps(), 'password', 'fr');
      session.updatePassword({ symbols: '' });
      expect(session.getState().result).toEqual({
        status: 'invalid',
        issues: [{ code: 'kind-empty', kind: 'symbol' }],
      });
      session.updatePassword({ kinds: ['lower', 'upper', 'digit'] });
      expect(ready(session.getState().result).values[0]).toMatch(/^[a-zA-Z0-9]{16}$/u);
    });
  });

  describe('A2, A8: passphrase and the language of its words', () => {
    it('loads the list of the site language, then draws', async () => {
      const loader = manualLoader();
      const session = new PasswordsSession(deps({ loadWordList: loader.load }), 'passphrase', 'fr');
      expect(session.getState().result).toEqual({ status: 'loading' });
      expect(loader.asked).toEqual(['fr']);
      await loader.settle();
      const result = ready(session.getState().result);
      const words = (result.values[0] ?? '').split('-');
      expect(words).toHaveLength(7);
      for (const word of words) {
        expect(LISTS.fr.words).toContain(word.toLowerCase());
      }
      expect(result.bits).toBe(21); // 7 words of a list of 8: 3 bits each.
    });

    it('loads a list once only', async () => {
      const load = vi.fn((language: WordLanguage) => Promise.resolve(LISTS[language]));
      const session = new PasswordsSession(deps({ loadWordList: load }), 'passphrase', 'en');
      await flush();
      session.regenerate();
      session.updatePassphrase({ separator: '.' });
      expect(load).toHaveBeenCalledTimes(1);
      expect(ready(session.getState().result).values[0]).toContain('.');
    });

    it('follows the site language until the user picks one', async () => {
      const session = new PasswordsSession(deps(), 'passphrase', 'en');
      await flush();
      session.followSiteLanguage('fr');
      await flush();
      expect(session.getState().passphrase.language).toBe('fr');
      expect(LISTS.fr.words).toContain(
        (ready(session.getState().result).values[0] ?? '').split('-')[0]?.toLowerCase(),
      );

      session.chooseLanguage('en');
      await flush();
      session.followSiteLanguage('fr');
      expect(session.getState().passphrase).toMatchObject({ language: 'en', languageChosen: true });
    });

    it('changes the language in another mode without drawing a passphrase', () => {
      const load = vi.fn((language: WordLanguage) => Promise.resolve(LISTS[language]));
      const session = new PasswordsSession(deps({ loadWordList: load }), 'password', 'en');
      const draw = session.getState().draw;
      session.followSiteLanguage('fr');
      session.followSiteLanguage('fr');
      expect(session.getState().passphrase.language).toBe('fr');
      expect(session.getState().draw).toBe(draw);
      expect(load).not.toHaveBeenCalled();
    });

    it('drops a stale list: the last language asked wins', async () => {
      const loader = manualLoader();
      const session = new PasswordsSession(deps({ loadWordList: loader.load }), 'passphrase', 'en');
      session.chooseLanguage('fr');
      expect(loader.asked).toEqual(['en', 'fr']);
      await loader.settle(); // en answers late
      expect(session.getState().result).toEqual({ status: 'loading' });
      await loader.settle(); // fr
      expect(LISTS.fr.words).toContain(
        (ready(session.getState().result).values[0] ?? '').split('-')[0]?.toLowerCase(),
      );
    });

    it('does not draw a passphrase when the list arrives after leaving the mode', async () => {
      const loader = manualLoader();
      const session = new PasswordsSession(deps({ loadWordList: loader.load }), 'passphrase', 'en');
      session.setMode('pin');
      const pin = ready(session.getState().result).values[0];
      await loader.settle();
      expect(ready(session.getState().result).values[0]).toBe(pin);
    });
  });

  describe('E4: the list does not load', () => {
    it('says so, and tries again on demand', async () => {
      const loader = manualLoader();
      const session = new PasswordsSession(deps({ loadWordList: loader.load }), 'passphrase', 'en');
      await loader.settle(true);
      expect(session.getState().result).toEqual({ status: 'error', error: 'list-failed' });
      session.regenerate();
      expect(session.getState().result).toEqual({ status: 'loading' });
      await loader.settle();
      expect(session.getState().result.status).toBe('ready');
    });

    it('ignores a failure of a list no longer asked for', async () => {
      const loader = manualLoader();
      const session = new PasswordsSession(deps({ loadWordList: loader.load }), 'passphrase', 'en');
      session.chooseLanguage('fr');
      await loader.settle(true); // en fails, too late to matter
      expect(session.getState().result).toEqual({ status: 'loading' });
    });
  });

  describe('A3: PIN', () => {
    it('draws 6 digits by default, never an easy one, with the number of codes', () => {
      const session = new PasswordsSession(deps(), 'pin', 'en');
      const result = ready(session.getState().result);
      expect(result.values[0]).toMatch(/^\d{6}$/u);
      expect(result.combinations).toBe(999_980n);
    });
  });

  describe('A4: several values', () => {
    it('draws as many as asked, all different', () => {
      const session = new PasswordsSession(deps(), 'password', 'en');
      session.setCount(50);
      const values = ready(session.getState().result).values;
      expect(values).toHaveLength(50);
      expect(new Set(values).size).toBe(50);
    });
  });

  describe('A5: mask', () => {
    it('hides and shows without drawing again', () => {
      const session = new PasswordsSession(deps(), 'password', 'en');
      const before = session.getState().result;
      session.toggleMask();
      expect(session.getState().masked).toBe(true);
      expect(session.getState().result).toBe(before);
      session.toggleMask();
      expect(session.getState().masked).toBe(false);
    });
  });

  describe('A6: switching mode keeps the settings of each mode', () => {
    it('draws in the new mode and comes back to the old settings', async () => {
      const session = new PasswordsSession(deps(), 'password', 'en');
      session.updatePassword({ length: 30 });
      session.setMode('passphrase');
      await flush();
      expect(ready(session.getState().result).values[0]).toContain('-');
      session.setMode('password');
      expect(ready(session.getState().result).values[0]).toHaveLength(30);
    });

    it('does nothing when the mode stays', () => {
      const session = new PasswordsSession(deps(), 'pin', 'en');
      const draw = session.getState().draw;
      session.setMode('pin');
      expect(session.getState().draw).toBe(draw);
    });
  });

  describe('E1: no secure randomness', () => {
    it('refuses to draw rather than use a weak one', () => {
      const session = new PasswordsSession(
        deps({
          createSource: () => {
            throw new RandomError('no-crypto', 'no crypto');
          },
        }),
        'password',
        'en',
      );
      expect(session.getState().result).toEqual({ status: 'error', error: 'no-crypto' });
    });

    it('lets any other failure through', () => {
      expect(
        () =>
          new PasswordsSession(
            deps({
              createSource: () => {
                throw new TypeError('bug');
              },
            }),
            'password',
            'en',
          ),
      ).toThrow(TypeError);
    });
  });

  describe('E6: a draw that never fits', () => {
    it('gives up after the retry limit and says so', () => {
      // Always the first character of the alphabet: the other kinds never come.
      const source: RandomSource = new ConstantSource(0);
      const session = new PasswordsSession(deps({ createSource: () => source }), 'password', 'en');
      expect(session.getState().result).toEqual({ status: 'error', error: 'retry-limit' });
    });
  });
});
