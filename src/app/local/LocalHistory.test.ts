import { LocalHistory } from './LocalHistory';

const NOW = new Date('2026-12-05T09:00:00');

describe('LocalHistory', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = window.localStorage;
    storage.clear();
  });

  it('keeps recent files and tools by default, without copies of the files (D-036)', () => {
    expect(new LocalHistory(storage).settings()).toEqual({
      recentFiles: true,
      keepFileCopies: false,
      recentTools: true,
    });
  });

  it('remembers the files handed to a tool, by name', () => {
    const history = new LocalHistory(storage);

    history.filesOpened(['a.pdf', 'b.pdf'], 'pdf-organizer', NOW);

    expect(history.files.list().map((entry) => entry.name)).toEqual(['a.pdf', 'b.pdf']);
  });

  it('remembers the tools opened', () => {
    const history = new LocalHistory(storage);

    history.toolOpened('vat', NOW);

    expect(history.tools.list()).toEqual([{ tool: 'vat', date: NOW }]);
  });

  it('keeps its settings in the browser', () => {
    new LocalHistory(storage).change('recentTools', false);

    expect(new LocalHistory(storage).settings().recentTools).toBe(false);
  });

  it('records no file and forgets the list once recent files are turned off', () => {
    const history = new LocalHistory(storage);
    history.filesOpened(['a.pdf'], 'pdf-organizer', NOW);

    history.change('recentFiles', false);
    history.filesOpened(['b.pdf'], 'pdf-organizer', NOW);

    expect(history.files.list()).toEqual([]);
    expect(storage.getItem('zap.recent-files')).toBeNull();
  });

  it('records no tool and forgets the list once recent tools are turned off', () => {
    const history = new LocalHistory(storage);
    history.toolOpened('vat', NOW);

    history.change('recentTools', false);
    history.toolOpened('qr-codes', NOW);

    expect(history.tools.list()).toEqual([]);
  });

  it('keeps copies of files only while recent files are on', () => {
    const history = new LocalHistory(storage);
    history.change('keepFileCopies', true);
    expect(history.settings().keepFileCopies).toBe(true);

    history.change('recentFiles', false);
    expect(history.settings().keepFileCopies).toBe(false);

    history.change('keepFileCopies', true);
    expect(history.settings().keepFileCopies).toBe(false);
  });

  it('ignores stored settings that are not booleans', () => {
    storage.setItem('zap.settings', JSON.stringify({ recentFiles: 'no', recentTools: false }));

    expect(new LocalHistory(storage).settings()).toEqual({
      recentFiles: true,
      keepFileCopies: false,
      recentTools: false,
    });
  });

  it('tells its listeners about any change', () => {
    const history = new LocalHistory(storage);
    const listener = vi.fn();
    const leave = history.subscribe(listener);

    history.toolOpened('vat', NOW);
    history.filesOpened(['a.pdf'], 'pdf-organizer', NOW);
    history.change('recentTools', false);
    leave();
    history.toolOpened('vat', NOW);

    expect(listener).toHaveBeenCalled();
    const calls = listener.mock.calls.length;
    history.change('recentFiles', false);
    expect(listener).toHaveBeenCalledTimes(calls);
  });

  it('erases its lists and settings on clear', () => {
    const history = new LocalHistory(storage);
    history.change('recentTools', false);
    history.filesOpened(['a.pdf'], 'pdf-organizer', NOW);

    history.clear();

    expect(history.files.list()).toEqual([]);
    expect(history.settings().recentTools).toBe(true);
    expect(storage.length).toBe(0);
  });
});
