import { StoredState, type Codec } from './StoredState';

/** Tool ids are lower-case slugs; anything else in storage is ignored. */
export const TOOL_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** The longest file name most systems allow. */
const MAX_NAME_LENGTH = 255;

interface Dated {
  readonly date: Date;
}

/** A tool opened lately. */
export interface RecentTool extends Dated {
  readonly tool: string;
}

/** A file opened lately: its name and the tool it went to. Never its content. */
export interface RecentFile extends Dated {
  readonly name: string;
  readonly tool: string;
}

interface RecentRules<T extends Dated> {
  readonly key: string;
  readonly max: number;
  /** Two entries for the same thing: the newer replaces the older. */
  readonly same: (a: T, b: T) => boolean;
  /** The entry, or undefined when the stored data is not a valid one. */
  readonly parse: (data: Record<string, unknown>, date: Date) => T | undefined;
}

function listCodec<T extends Dated>(rules: RecentRules<T>): Codec<readonly T[]> {
  return {
    empty: [],
    parse: (data) =>
      Array.isArray(data)
        ? data.flatMap((raw: unknown) => {
            if (typeof raw !== 'object' || raw === null) {
              return [];
            }
            const fields = raw as Record<string, unknown>;
            if (typeof fields['date'] !== 'string') {
              return [];
            }
            const date = new Date(fields['date']);
            if (Number.isNaN(date.getTime())) {
              return [];
            }
            const entry = rules.parse(fields, date);
            return entry === undefined ? [] : [entry];
          })
        : [],
    serialize: (entries) => entries.map((entry) => ({ ...entry, date: entry.date.toISOString() })),
  };
}

/** The last things used in this browser, newest first, kept to a few. */
export class RecentList<T extends Dated> {
  private readonly state: StoredState<readonly T[]>;

  constructor(
    storage: Storage,
    private readonly rules: RecentRules<T>,
  ) {
    this.state = new StoredState(storage, rules.key, listCodec(rules));
  }

  /** Newest first. The same array is returned until something changes. */
  list(): readonly T[] {
    return this.state.get();
  }

  record(entry: T): void {
    const others = this.list().filter((old) => !this.rules.same(old, entry));
    const sorted = [entry, ...others].sort((a, b) => b.date.getTime() - a.date.getTime());
    this.state.set(sorted.slice(0, this.rules.max));
  }

  clear(): void {
    this.state.clear();
  }

  subscribe(listener: () => void): () => void {
    return this.state.subscribe(listener);
  }
}

export const RecentTools = {
  create(storage: Storage): RecentList<RecentTool> {
    return new RecentList<RecentTool>(storage, {
      key: 'zap.recent-tools',
      max: 8,
      same: (a, b) => a.tool === b.tool,
      parse: ({ tool }, date) =>
        typeof tool === 'string' && TOOL_ID.test(tool) ? { tool, date } : undefined,
    });
  },
};

export const RecentFiles = {
  create(storage: Storage): RecentList<RecentFile> {
    return new RecentList<RecentFile>(storage, {
      key: 'zap.recent-files',
      max: 10,
      same: (a, b) => a.name === b.name && a.tool === b.tool,
      parse: ({ name, tool }, date) =>
        typeof name === 'string' &&
        name !== '' &&
        name.length <= MAX_NAME_LENGTH &&
        typeof tool === 'string' &&
        TOOL_ID.test(tool)
          ? { name, tool, date }
          : undefined,
    });
  },
};
