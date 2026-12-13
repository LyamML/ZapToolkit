/** Every source file of the random engine and of the tool but the tests, as text. */
const SOURCES = Object.entries(
  import.meta.glob<string>(
    [
      '/src/engines/random/**/*.ts',
      '/src/tools/passwords/**/*.{ts,tsx}',
      '!/src/**/*.test.{ts,tsx}',
    ],
    { query: '?raw', import: 'default', eager: true },
  ),
);

describe('random engine sources (spec § 3, § 5)', () => {
  it('reads the source files', () => {
    expect(SOURCES.length).toBeGreaterThan(10);
  });

  it.each(SOURCES)('%s uses no Math.random, innerHTML or eval', (_path, text) => {
    expect(text).not.toMatch(/Math\s*\.\s*random/);
    expect(text).not.toMatch(/innerHTML|dangerouslySetInnerHTML|\beval\s*\(/);
  });
});
