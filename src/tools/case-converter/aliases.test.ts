import { catalog } from '../../app/catalog/catalogData';
import { CASE_CONVERTER_ALIASES, isCasePreset, pathOf, presetOf } from './aliases';
import { CASE_STYLES } from './CaseConverterSession';

describe('case converter aliases', () => {
  it('has the main page and one page for each case, under /developer/case', () => {
    expect(CASE_CONVERTER_ALIASES).toHaveLength(CASE_STYLES.length + 1);
    const paths = CASE_CONVERTER_ALIASES.map((alias) => alias.path);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths[0]).toBe('/developer/case');
    for (const path of paths) expect(path.startsWith('/developer/case')).toBe(true);
    for (const style of CASE_STYLES) {
      expect(CASE_CONVERTER_ALIASES.filter((alias) => alias.preset === style)).toHaveLength(1);
    }
  });

  it('has the aliases of the catalogue, and the catalogue gives its address', () => {
    const entry = catalog.findTool('case-converter')?.tool;
    expect(entry?.path).toBe('/developer/case');
    const slugs = CASE_CONVERTER_ALIASES.map((alias) => alias.slug).sort();
    expect([...(entry?.aliases ?? [])].sort()).toEqual(slugs);
  });

  it('reads a preset, and refuses an unknown one', () => {
    expect(isCasePreset('all')).toBe(true);
    expect(presetOf('title')).toBe('title');
    expect(() => presetOf('train')).toThrow(RangeError);
  });

  it('gives the address of a case, the main one for none', () => {
    expect(pathOf('kebab')).toBe('/developer/case/kebab-case');
    expect(pathOf('all')).toBe('/developer/case');
  });
});
