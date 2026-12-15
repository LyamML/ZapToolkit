import { catalog } from '../../app/catalog/catalogData';
import { CRON_ALIASES, modeOf, pathOf } from './aliases';
import { cronHelper } from './definition';

describe('cron aliases', () => {
  it('lives under /dates-and-times/cron, one page for every alias', () => {
    expect(cronHelper.aliases).toBe(CRON_ALIASES);
    for (const alias of CRON_ALIASES) {
      expect(alias.path.startsWith('/dates-and-times/cron')).toBe(true);
    }
    expect(pathOf('build')).toBe('/dates-and-times/cron/build');
    expect(pathOf('read')).toBe('/dates-and-times/cron');
  });

  it('falls back to reading for an unknown preset', () => {
    expect(modeOf('build')).toBe('build');
    expect(modeOf('nonsense')).toBe('read');
  });

  it('matches its catalogue entry', () => {
    const entry = catalog.findTool(cronHelper.id)?.tool;
    expect(entry?.path).toBe(CRON_ALIASES[0].path);
    expect(entry?.aliases).toEqual(CRON_ALIASES.map((alias) => alias.slug));
  });

  it('keeps no recent file', () => {
    expect(cronHelper.recentFiles).toBe(false);
  });
});
