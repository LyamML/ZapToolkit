import {
  RecentFiles,
  RecentTools,
  type RecentFile,
  type RecentList,
  type RecentTool,
} from './RecentList';
import { StoredState, type Codec } from './StoredState';

/** The history settings of the Paramètres page (D-036). */
export interface HistorySettings {
  /** Keep the name of the last files opened, to find them again on the home page. */
  readonly recentFiles: boolean;
  /** Also keep a copy of each of those files, in this browser. Needs `recentFiles`. */
  readonly keepFileCopies: boolean;
  /** Keep the last tools opened. */
  readonly recentTools: boolean;
}

export type HistorySetting = keyof HistorySettings;

const DEFAULTS: HistorySettings = { recentFiles: true, keepFileCopies: false, recentTools: true };

const settingsCodec: Codec<HistorySettings> = {
  empty: DEFAULTS,
  parse: (data) => {
    if (typeof data !== 'object' || data === null) {
      return DEFAULTS;
    }
    const stored = data as Record<string, unknown>;
    const pick = (name: HistorySetting): boolean => {
      const value = stored[name];
      return typeof value === 'boolean' ? value : DEFAULTS[name];
    };
    const recentFiles = pick('recentFiles');
    return {
      recentFiles,
      keepFileCopies: recentFiles && pick('keepFileCopies'),
      recentTools: pick('recentTools'),
    };
  },
  serialize: (settings) => settings,
};

/**
 * What this browser remembers of the user's visits: recent files (names only) and recent
 * tools, each with an on / off setting. Turning one off also forgets what it kept.
 */
export class LocalHistory {
  readonly files: RecentList<RecentFile>;
  readonly tools: RecentList<RecentTool>;
  private readonly stored: StoredState<HistorySettings>;

  constructor(storage: Storage) {
    this.stored = new StoredState(storage, 'zap.settings', settingsCodec);
    this.files = RecentFiles.create(storage);
    this.tools = RecentTools.create(storage);
  }

  static forBrowser(): LocalHistory {
    return new LocalHistory(window.localStorage);
  }

  /** The same object is returned until a setting changes. */
  settings(): HistorySettings {
    return this.stored.get();
  }

  change(name: HistorySetting, value: boolean): void {
    const current = this.settings();
    if (name === 'keepFileCopies' && value && !current.recentFiles) {
      return; // Copies of files that are not listed would be lost.
    }
    const next = { ...current, [name]: value };
    if (!next.recentFiles) {
      next.keepFileCopies = false;
      this.files.clear();
    }
    if (!next.recentTools) {
      this.tools.clear();
    }
    this.stored.set(next);
  }

  filesOpened(names: readonly string[], tool: string, date: Date): void {
    if (this.settings().recentFiles) {
      // Last first, so the list keeps the order in which the files were given.
      for (const name of [...names].reverse()) {
        this.files.record({ name, tool, date });
      }
    }
  }

  toolOpened(tool: string, date: Date): void {
    if (this.settings().recentTools) {
      this.tools.record({ tool, date });
    }
  }

  subscribe(listener: () => void): () => void {
    const leave = [
      this.stored.subscribe(listener),
      this.files.subscribe(listener),
      this.tools.subscribe(listener),
    ];
    return () => {
      for (const unsubscribe of leave) {
        unsubscribe();
      }
    };
  }

  /** Forgets every list and setting: the defaults come back. */
  clear(): void {
    this.files.clear();
    this.tools.clear();
    this.stored.clear();
  }
}
