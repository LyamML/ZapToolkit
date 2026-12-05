import packageJson from '../../../package.json?raw';

/** Every source file of the site but the tests, as text. */
const SOURCES = Object.entries(
  import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
);

describe('image tool security rules (D-050 § 2)', () => {
  it('pins the WebAssembly encoders to exact versions', () => {
    expect(packageJson).toContain('"@jsquash/avif": "2.1.1"');
    expect(packageJson).toContain('"@jsquash/webp": "1.5.0"');
    expect(packageJson).not.toMatch(/"@jsquash\/[a-z]+": "[\^~]/);
  });

  it('loads jSquash in two adapters only, on demand', () => {
    const users = SOURCES.filter(([, text]) => text.includes('@jsquash/')).map(([path]) => path);

    expect(users.sort()).toEqual([
      '/src/workers/JsquashAvifEncoder.ts',
      '/src/workers/JsquashWebpEncoder.ts',
    ]);
    for (const [path, text] of SOURCES.filter(([file]) => users.includes(file))) {
      expect(text, path).not.toMatch(/^\s*import\s[^(]*['"]@jsquash\//m);
      expect(text, path).toMatch(/import\(\s*['"]@jsquash\//);
    }
  });

  it('never puts an SVG in the page: it is only read as an image', () => {
    const tool = SOURCES.filter(([path]) => path.startsWith('/src/tools/image-optimizer/'));

    for (const [path, text] of tool) {
      expect(text, path).not.toMatch(/dangerouslySetInnerHTML|innerHTML|DOMParser/);
    }
  });
});
