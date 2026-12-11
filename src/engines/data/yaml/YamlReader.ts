import {
  isAlias,
  isMap,
  isScalar,
  isSeq,
  parseAllDocuments,
  visit,
  type Alias,
  type Document,
  type Node as YamlNode,
  type Pair,
  type Scalar,
  type YAMLError,
  type YAMLMap,
} from 'yaml';

import type { JsonMember } from '../../json/JsonNode';
import { LineIndex } from '../../json/LineIndex';
import { DataError, type SourceIssueReason, type SourcePosition } from '../DataError';
import { DATA_LIMITS, type DataLimits } from '../DataLimits';
import type { NoOptions } from '../DataOptions';
import type { FormatReader, ReadResult } from '../FormatReader';
import { LossLog } from '../model/Loss';
import {
  arrayValue,
  booleanValue,
  member,
  nullValue,
  numberValue,
  objectValue,
  stringValue,
  type ValueNode,
} from '../model/ValueTree';

/**
 * YAML 1.2 core schema only: `yes`, `no`, `on`, `off` stay text, no YAML 1.1 octal. Big
 * integers come as `BigInt`, keys written twice are errors, merge keys `<<` are resolved
 * (question 11). The aliases are expanded by Zap's own walk, which counts them.
 */
const PARSE_OPTIONS = {
  version: '1.2',
  schema: 'core',
  intAsBigInt: true,
  uniqueKeys: true,
  merge: true,
  prettyErrors: false,
} as const;

/** Tags of the core schema: no loss when one is written out (`!!str 12`). */
const CORE_TAGS = new Set(
  ['str', 'int', 'float', 'bool', 'null', 'map', 'seq'].map((name) => `tag:yaml.org,2002:${name}`),
);

/** YAML 1.1 booleans, text in YAML 1.2: the page notes the first ones met. */
const BOOLEAN_WORDS = new Set(
  ['y', 'yes', 'n', 'no', 'on', 'off'].flatMap((word) => [
    word,
    word.toUpperCase(),
    word.charAt(0).toUpperCase() + word.slice(1),
  ]),
);

/** A YAML float as JSON writes it: `+1.5` → `1.5`, `.5` → `0.5`, `1.` → `1.0`, `01.5` → `1.5`. */
export function jsonNumberText(source: string): string | undefined {
  const match = /^([-+]?)(\d*)(?:\.(\d*))?([eE][-+]?\d+)?$/.exec(source);
  if (match === null || (match[2] === '' && (match[3] ?? '') === '')) return undefined;
  const sign = match[1] === '-' ? '-' : '';
  const integer = (match[2] ?? '').replace(/^0+(?=\d)/, '') || '0';
  const fraction = match[3] === undefined ? '' : `.${match[3] === '' ? '0' : match[3]}`;
  return `${sign}${integer}${fraction}${match[4] ?? ''}`;
}

/**
 * What a container and each of its items weigh against the output limit while the tree is
 * built: an alias to a list of empty lists builds nodes, not text.
 */
const CONTAINER_WEIGHT = 16;
const ITEM_WEIGHT = 8;
/** Values an expansion of aliases may build, whatever they weigh. */
const MAX_EXPANDED_NODES = 1_000_000;

/** An anchor: `&name` after a space, a line start or a flow indicator. */
const ANCHOR = /(?<![^\s[{,])&[^\s,[\]{}]/g;

/**
 * Counts the anchors of a text, stopping above the limit. An approximation (an `&` in a
 * quoted text counts too), made to refuse before the parser starts: it is quadratic in the
 * number of anchors, and a text of 30 000 of them takes seconds.
 */
function tooManyAnchors(text: string, limit: number): boolean {
  ANCHOR.lastIndex = 0;
  let count = 0;
  while (ANCHOR.exec(text) !== null) {
    count += 1;
    if (count > limit) return true;
  }
  return false;
}

/**
 * Reads YAML into the common tree (spec § 2.4): several documents become one array, aliases
 * and merge keys are expanded (at most 100, never past the output limit), tags other than
 * the core ones are read as text, keys that are not text become text; each of these is
 * reported. Nothing is ever built from a tag: no function, no class.
 */
export class YamlReader implements FormatReader<NoOptions> {
  constructor(private readonly limits: DataLimits = DATA_LIMITS) {}

  read(text: string): ReadResult {
    if (tooManyAnchors(text, this.limits.maxAnchors)) {
      throw new DataError('anchor-limit', { limit: this.limits.maxAnchors });
    }
    const documents = parseAllDocuments(text, PARSE_OPTIONS);
    const lines = new LineIndex(text);
    for (const document of documents) {
      const error = document.errors[0];
      if (error !== undefined) throw sourceError(error, lines);
    }
    const losses = new LossLog();
    const walk = new YamlWalk(this.limits, losses, lines);
    const values = documents.map((document) => walk.document(document));
    if (walk.aliases > 0) losses.add('yaml-anchors-expanded', { count: walk.aliases });
    if (walk.comments > 0) losses.add('comments-dropped', { count: walk.comments });
    if (values.length > 1) losses.add('yaml-multi-document', { count: values.length });
    const tree = values.length > 1 ? arrayValue(values) : (values[0] ?? nullValue());
    return { tree, losses: losses.list(), stats: { documents: values.length } };
  }
}

function sourceError(error: YAMLError, lines: LineIndex): DataError {
  if (error.code === 'RESOURCE_EXHAUSTION') {
    return new DataError('too-deep', { limit: DATA_LIMITS.maxDepth });
  }
  const reason: SourceIssueReason =
    error.code === 'DUPLICATE_KEY'
      ? 'yaml-duplicate-key'
      : error.code === 'TAB_AS_INDENT'
        ? 'yaml-tab-indent'
        : 'yaml-syntax';
  const at = error.linePos?.[0];
  const position = at === undefined ? lines.at(error.pos[0]) : { line: at.line, column: at.col };
  return new DataError('invalid-source', { reason, position });
}

/** One walk over the documents of a text, with the counts its limits need. */
class YamlWalk {
  aliases = 0;
  comments = 0;
  /** What the expanded tree would weigh, roughly, in bytes. */
  private weight = 0;
  /** Values built while an alias is expanded. */
  private expanded = 0;
  /** The nodes being expanded: an alias to one of them is a loop. */
  private readonly active = new Set<YamlNode>();
  private document_: Document.Parsed | undefined;

  constructor(
    private readonly limits: DataLimits,
    private readonly losses: LossLog,
    private readonly lines: LineIndex,
  ) {}

  document(document: Document.Parsed): ValueNode {
    this.document_ = document;
    this.comments += countLines(document.commentBefore) + countLines(document.comment);
    visit(document, {
      Node: (_, node) => {
        this.comments += countLines(node.commentBefore) + countLines(node.comment);
      },
    });
    return document.contents === null ? nullValue() : this.node(document.contents, 0);
  }

  private node(node: YamlNode, depth: number): ValueNode {
    if (isAlias(node)) return this.alias(node, depth);
    if (isScalar(node)) return this.scalar(node);
    if (depth >= this.limits.maxDepth) {
      throw new DataError('too-deep', { limit: this.limits.maxDepth });
    }
    this.noteTag(node.tag, isMap(node) ? 'map' : 'seq');
    this.grow(CONTAINER_WEIGHT);
    if (isMap(node)) return this.map(node, depth + 1);
    if (isSeq(node)) {
      return arrayValue(
        node.items.map((item) => {
          this.grow(ITEM_WEIGHT);
          return item === null ? nullValue() : this.node(item as YamlNode, depth + 1);
        }),
      );
    }
    return nullValue();
  }

  private alias(node: Alias, depth: number): ValueNode {
    this.aliases += 1;
    if (this.aliases > this.limits.maxAliases) {
      throw new DataError('alias-limit', { limit: this.limits.maxAliases });
    }
    const target = node.resolve(this.document_ as Document.Parsed);
    if (target === undefined) {
      throw new DataError('invalid-source', {
        reason: 'yaml-syntax',
        position: this.positionOf(node),
      });
    }
    if (this.active.has(target)) {
      throw new DataError('alias-limit', { limit: this.limits.maxAliases });
    }
    this.active.add(target);
    try {
      return this.node(target, depth);
    } finally {
      this.active.delete(target);
    }
  }

  private scalar(node: Scalar): ValueNode {
    const source = node.source ?? '';
    this.grow(source.length + 1);
    if (node.tag !== undefined && !CORE_TAGS.has(node.tag)) {
      this.losses.add('yaml-custom-tag', { item: shortTag(node.tag) });
      return stringValue(typeof node.value === 'string' ? node.value : source);
    }
    const { value } = node;
    if (value === null) return nullValue();
    if (typeof value === 'boolean') return booleanValue(value);
    if (typeof value === 'bigint') {
      // A decimal keeps its sign: `-0` stays `-0`.
      const decimal = /^[-+]?\d+$/.test(source.trim()) ? jsonNumberText(source.trim()) : undefined;
      return numberValue(decimal ?? value.toString());
    }
    if (typeof value === 'number') {
      const raw = Number.isFinite(value) ? jsonNumberText(source.trim()) : undefined;
      if (raw === undefined) {
        this.losses.add('non-finite-number', { item: source });
        return stringValue(source);
      }
      return numberValue(raw);
    }
    if (typeof value === 'string') {
      if (node.type === 'PLAIN' && BOOLEAN_WORDS.has(value)) {
        this.losses.add('yaml-boolean-word', { item: value });
      }
      return stringValue(value);
    }
    return stringValue(source);
  }

  private map(node: YAMLMap, depth: number): ValueNode {
    const pairs = node.items as Pair<YamlNode | null, YamlNode | null>[];
    const explicit = new Set(
      pairs.filter((pair) => !isMergeKey(pair.key)).map((pair) => this.keyText(pair.key, false)),
    );
    const entries: JsonMember[] = [];
    const present = new Set<string>();
    for (const pair of pairs) {
      if (isMergeKey(pair.key)) {
        for (const merged of this.mergeSources(pair.value, depth)) {
          if (!explicit.has(merged.key) && !present.has(merged.key)) {
            present.add(merged.key);
            entries.push(merged);
          }
        }
        continue;
      }
      const key = this.keyText(pair.key, true);
      this.grow(key.length + 2);
      present.add(key);
      entries.push(member(key, pair.value === null ? nullValue() : this.node(pair.value, depth)));
    }
    return objectValue(entries);
  }

  /** The members a `<<` brings: one mapping, or a list of them (the first ones win). */
  private mergeSources(value: YamlNode | null, depth: number): JsonMember[] {
    const sources = value !== null && isSeq(value) ? (value.items as YamlNode[]) : [value];
    const members: JsonMember[] = [];
    for (const source of sources) {
      const merged = source === null ? undefined : this.node(source, depth);
      if (merged?.kind !== 'object') {
        throw new DataError('invalid-source', {
          reason: 'yaml-syntax',
          position: this.positionOf(source ?? value),
        });
      }
      members.push(...merged.entries);
    }
    return members;
  }

  /** A key as text; a key that is not text is reported (once, when `report`). */
  private keyText(key: YamlNode | null, report: boolean): string {
    const node =
      key !== null && isAlias(key) ? key.resolve(this.document_ as Document.Parsed) : key;
    if (node === null || node === undefined) {
      if (report) this.losses.add('yaml-nonstring-key', { item: 'null' });
      return 'null';
    }
    if (!isScalar(node)) {
      throw new DataError('invalid-source', {
        reason: 'yaml-complex-key',
        position: this.positionOf(node),
      });
    }
    if (typeof node.value === 'string') return node.value;
    const text = node.source ?? String(node.value);
    if (report) this.losses.add('yaml-nonstring-key', { item: text });
    return text;
  }

  private noteTag(tag: string | undefined, kind: 'map' | 'seq'): void {
    if (tag !== undefined && tag !== `tag:yaml.org,2002:${kind}`) {
      this.losses.add('yaml-custom-tag', { item: shortTag(tag) });
    }
  }

  /** Counts what the expansion builds: aliases cannot make a tree past the output limit. */
  private grow(bytes: number): void {
    this.weight += bytes;
    if (this.active.size > 0) this.expanded += 1;
    if (this.weight > this.limits.maxOutputBytes || this.expanded > MAX_EXPANDED_NODES) {
      throw new DataError('alias-limit', { limit: this.limits.maxAliases });
    }
  }

  private positionOf(node: YamlNode | null): SourcePosition {
    return this.lines.at(node?.range?.[0] ?? 0);
  }
}

function isMergeKey(key: unknown): boolean {
  return isScalar(key) && typeof key.value === 'symbol' && key.value.description === '<<';
}

/** `tag:yaml.org,2002:binary` → `!!binary`; other tags as written. */
function shortTag(tag: string): string {
  return tag.startsWith('tag:yaml.org,2002:') ? `!!${tag.slice('tag:yaml.org,2002:'.length)}` : tag;
}

function countLines(comment: string | null | undefined): number {
  return comment === null || comment === undefined || comment === ''
    ? 0
    : comment.split('\n').length;
}
