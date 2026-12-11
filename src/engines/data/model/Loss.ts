/**
 * What a reader or a writer could not carry over (spec § 2.7). Never blocking: the page
 * shows one line under the output, in its own words, from the `kind` and the details.
 */
export type LossKind =
  /** Comments of a YAML, TOML or XML source. */
  | 'comments-dropped'
  /** YAML aliases and merge keys expanded; `count` = aliases. */
  | 'yaml-anchors-expanded'
  /** Several YAML documents read as one array; `count` = documents. */
  | 'yaml-multi-document'
  /** A `!!binary` or custom YAML tag read as text; `items` = the tags. */
  | 'yaml-custom-tag'
  /** A YAML key that is not text (`1: x`) turned into text; `items` = the keys. */
  | 'yaml-nonstring-key'
  /** `yes`, `no`, `on`, `off`… read as text (YAML 1.2); `items` = the words. */
  | 'yaml-boolean-word'
  /** XML attributes written as `@name` keys; `count` = attributes. */
  | 'xml-attributes'
  /** Text mixed with child elements: its order is lost; `count` = elements. */
  | 'xml-mixed-content'
  | 'xml-doctype'
  | 'xml-processing-instruction'
  /** A key that is not a valid XML name; `items` = `from → to` pairs. */
  | 'xml-name-sanitized'
  /** TOML dates and times read as ISO 8601 texts. */
  | 'toml-datetime-as-text'
  /** `null` removed from TOML objects; `where` = paths. */
  | 'toml-null-dropped'
  /** `.inf`, `.nan` kept as text; `items` = the values. */
  | 'non-finite-number'
  /** Types guessed from text (CSV, XML); `breakdown` = numbers, booleans, nulls. */
  | 'type-guessed'
  /** `null` written as an empty cell. */
  | 'null-as-empty'
  /** CSV rows shorter or longer than the header; `where` = line numbers. */
  | 'ragged-row'
  /** A key or a column twice; `items` = the keys (and the new name of a column). */
  | 'duplicate-key'
  /** Formula guard: an apostrophe added in front of a cell. */
  | 'formula-neutralized'
  /** Nested objects flattened into `a.b` columns, or written as JSON text in a cell. */
  | 'structure-flattened'
  /** JSON Lines from a root that is not an array: one line. */
  | 'single-line-output'
  /** A number past the range of a double, written to YAML or TOML: read back as infinite. */
  | 'number-too-large'
  /** TOML: plain keys written before the tables that came first; `where` = the tables. */
  | 'toml-key-order'
  /** XML: arrays in arrays written as `<item>` elements; `where` = the paths. */
  | 'xml-array-item'
  /** XML: `""`, `null`, `[]` and `{}` all written as an empty element; `where` = the paths. */
  | 'xml-empty-value';

export interface Loss {
  readonly kind: LossKind;
  readonly count: number;
  /** Where: paths (`tools[2].note`) or line numbers, the first {@link LOSS_SAMPLES}. */
  readonly where?: readonly string[];
  /** What: tags, keys, names or values, the first {@link LOSS_SAMPLES}, without repeats. */
  readonly items?: readonly string[];
  /** `type-guessed` only: how many values became each type. */
  readonly breakdown?: Readonly<Partial<Record<'number' | 'boolean' | 'null', number>>>;
}

/** How many places and items a loss keeps, for the detailed list. */
export const LOSS_SAMPLES = 20;

interface Note {
  readonly count?: number;
  readonly where?: string;
  readonly item?: string;
  readonly breakdown?: 'number' | 'boolean' | 'null';
}

interface Entry {
  count: number;
  readonly where: string[];
  readonly items: string[];
  readonly breakdown: Map<'number' | 'boolean' | 'null', number>;
}

/** Gathers the losses of one reading or writing, in the order they were first met. */
export class LossLog {
  private readonly entries = new Map<LossKind, Entry>();

  /** Notes one loss (or `count` of them), with where and what if known. */
  add(kind: LossKind, note: Note = {}): void {
    let entry = this.entries.get(kind);
    if (entry === undefined) {
      entry = { count: 0, where: [], items: [], breakdown: new Map() };
      this.entries.set(kind, entry);
    }
    const count = note.count ?? 1;
    entry.count += count;
    if (note.where !== undefined && entry.where.length < LOSS_SAMPLES) {
      entry.where.push(note.where);
    }
    if (
      note.item !== undefined &&
      entry.items.length < LOSS_SAMPLES &&
      !entry.items.includes(note.item)
    ) {
      entry.items.push(note.item);
    }
    if (note.breakdown !== undefined) {
      entry.breakdown.set(note.breakdown, (entry.breakdown.get(note.breakdown) ?? 0) + count);
    }
  }

  /** Adds losses already gathered elsewhere (a reader's, then a writer's). */
  addAll(losses: readonly Loss[]): void {
    for (const loss of losses) {
      const base = { count: 0 };
      this.add(loss.kind, base);
      const entry = this.entries.get(loss.kind);
      if (entry === undefined) continue;
      entry.count += loss.count;
      for (const where of loss.where ?? []) {
        if (entry.where.length < LOSS_SAMPLES) entry.where.push(where);
      }
      for (const item of loss.items ?? []) {
        if (entry.items.length < LOSS_SAMPLES && !entry.items.includes(item)) {
          entry.items.push(item);
        }
      }
      for (const [type, count] of Object.entries(loss.breakdown ?? {})) {
        const key = type as 'number' | 'boolean' | 'null';
        entry.breakdown.set(key, (entry.breakdown.get(key) ?? 0) + count);
      }
    }
  }

  get size(): number {
    return this.entries.size;
  }

  list(): Loss[] {
    return [...this.entries].map(([kind, entry]) => {
      const loss: {
        kind: LossKind;
        count: number;
        where?: readonly string[];
        items?: readonly string[];
        breakdown?: Partial<Record<'number' | 'boolean' | 'null', number>>;
      } = { kind, count: entry.count };
      if (entry.where.length > 0) loss.where = [...entry.where];
      if (entry.items.length > 0) loss.items = [...entry.items];
      if (entry.breakdown.size > 0) loss.breakdown = Object.fromEntries(entry.breakdown);
      return loss;
    });
  }
}
