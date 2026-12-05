import { RecentFiles, RecentTools } from './RecentList';

function day(date: string): Date {
  return new Date(`${date}T09:00:00`);
}

describe('RecentTools', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = window.localStorage;
    storage.clear();
  });

  it('starts empty', () => {
    expect(RecentTools.create(storage).list()).toEqual([]);
  });

  it('lists the last tool opened first and keeps it in the browser', () => {
    const tools = RecentTools.create(storage);
    tools.record({ tool: 'qr-codes', date: day('2026-12-01') });
    tools.record({ tool: 'json-workshop', date: day('2026-12-03') });

    expect(RecentTools.create(storage).list()).toEqual([
      { tool: 'json-workshop', date: day('2026-12-03') },
      { tool: 'qr-codes', date: day('2026-12-01') },
    ]);
  });

  it('moves a tool opened again to the top instead of listing it twice', () => {
    const tools = RecentTools.create(storage);
    tools.record({ tool: 'qr-codes', date: day('2026-12-01') });
    tools.record({ tool: 'vat', date: day('2026-12-02') });
    tools.record({ tool: 'qr-codes', date: day('2026-12-04') });

    expect(tools.list().map((entry) => entry.tool)).toEqual(['qr-codes', 'vat']);
  });

  it('forgets the oldest past 8 tools', () => {
    const tools = RecentTools.create(storage);
    for (let index = 1; index <= 10; index += 1) {
      tools.record({ tool: `tool-${String(index)}`, date: new Date(2026, 11, index) });
    }

    expect(tools.list()).toHaveLength(8);
    expect(tools.list().at(-1)?.tool).toBe('tool-3');
  });

  it('skips stored entries that are not a tool id with a date', () => {
    storage.setItem(
      'zap.recent-tools',
      JSON.stringify([
        { tool: 'vat', date: day('2026-12-01').toISOString() },
        { tool: '<script>', date: day('2026-12-01').toISOString() },
        { tool: 'vat-2', date: 'not a date' },
        'vat',
      ]),
    );

    expect(RecentTools.create(storage).list()).toEqual([{ tool: 'vat', date: day('2026-12-01') }]);
  });

  it('forgets everything on clear', () => {
    const tools = RecentTools.create(storage);
    tools.record({ tool: 'vat', date: day('2026-12-01') });

    tools.clear();

    expect(tools.list()).toEqual([]);
    expect(storage.getItem('zap.recent-tools')).toBeNull();
  });
});

describe('RecentFiles', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = window.localStorage;
    storage.clear();
  });

  it('stores the file name, the tool and the date, never the file', () => {
    RecentFiles.create(storage).record({
      name: 'contrat.pdf',
      tool: 'pdf-organizer',
      date: day('2026-12-05'),
    });

    expect(JSON.parse(storage.getItem('zap.recent-files') ?? '')).toEqual([
      { name: 'contrat.pdf', tool: 'pdf-organizer', date: day('2026-12-05').toISOString() },
    ]);
  });

  it('lists the same name twice when it was opened in two tools', () => {
    const files = RecentFiles.create(storage);
    files.record({ name: 'a.pdf', tool: 'pdf-organizer', date: day('2026-12-01') });
    files.record({ name: 'a.pdf', tool: 'pdf-stamp', date: day('2026-12-02') });
    files.record({ name: 'a.pdf', tool: 'pdf-organizer', date: day('2026-12-03') });

    expect(files.list().map((entry) => entry.tool)).toEqual(['pdf-organizer', 'pdf-stamp']);
  });

  it('forgets the oldest past 10 files', () => {
    const files = RecentFiles.create(storage);
    for (let index = 1; index <= 12; index += 1) {
      files.record({
        name: `${String(index)}.pdf`,
        tool: 'pdf-organizer',
        date: new Date(2026, 11, index),
      });
    }

    expect(files.list()).toHaveLength(10);
  });

  it('skips stored names that are empty or too long', () => {
    const date = day('2026-12-01').toISOString();
    storage.setItem(
      'zap.recent-files',
      JSON.stringify([
        { name: '', tool: 'vat', date },
        { name: 'x'.repeat(256), tool: 'vat', date },
        { name: 'ok.csv', tool: 'csv-workshop', date },
      ]),
    );

    expect(
      RecentFiles.create(storage)
        .list()
        .map((entry) => entry.name),
    ).toEqual(['ok.csv']);
  });
});
