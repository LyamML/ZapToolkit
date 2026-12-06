import caveatLicence from '../../../../node_modules/@fontsource/caveat/LICENSE?raw';
import liberationLicence from '../../../../node_modules/@universal-office/font-files/LICENSE-liberation.txt?raw';

/**
 * The fonts Zap serves are copies of the files of pinned npm packages (versions in
 * package.json), never files fetched by hand: this test fails when a copy drifts.
 */
const served = import.meta.glob<string>(
  ['/public/fonts/liberation/*.ttf', '/public/fonts/handwriting/*.woff2'],
  { query: '?inline', import: 'default', eager: true },
);
const packaged = import.meta.glob<string>(
  [
    '/node_modules/@universal-office/font-files/liberation*.ttf',
    '/node_modules/@fontsource/caveat/files/caveat-latin*-400-normal.woff2',
  ],
  { query: '?inline', import: 'default', eager: true },
);
const licences = import.meta.glob<string>('/public/fonts/*/LICENSE', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Where each served file comes from. */
function sourceOf(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const liberation = /^Liberation(\w+?)-(\w+)\.ttf$/.exec(name);
  return liberation === null
    ? `/node_modules/@fontsource/caveat/files/${name}`
    : `/node_modules/@universal-office/font-files/liberation${(liberation[1] ?? '').toLowerCase()}-${(liberation[2] ?? '').toLowerCase()}.ttf`;
}

describe('served fonts', () => {
  it('serves the 12 Liberation styles and the handwriting font', () => {
    expect(Object.keys(served)).toHaveLength(14);
  });

  it.each(Object.keys(served))('%s is the file of its npm package', (path) => {
    expect(packaged[sourceOf(path)]).toBeDefined();
    expect(served[path]).toBe(packaged[sourceOf(path)]);
  });

  it('serves the licences of the packages, Liberation under the SIL Open Font License', () => {
    const liberation = licences['/public/fonts/liberation/LICENSE'];
    expect(liberation).toBe(liberationLicence);
    expect(liberation).toContain('SIL OPEN FONT LICENSE');
    expect(licences['/public/fonts/handwriting/LICENSE']).toBe(caveatLicence);
  });
});
