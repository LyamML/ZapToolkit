import { XMLParser, XMLValidator } from 'fast-xml-parser';

import type { JsonMember } from '../../json/JsonNode';
import { LineIndex } from '../../json/LineIndex';
import { DataError, type SourceIssueReason } from '../DataError';
import { DATA_LIMITS, type DataLimits } from '../DataLimits';
import type { XmlReadOptions } from '../DataOptions';
import type { FormatReader, ReadResult } from '../FormatReader';
import { guessValue } from '../csv/TypeGuesser';
import { LossLog } from '../model/Loss';
import {
  arrayValue,
  member,
  nullValue,
  objectValue,
  pathText,
  stringValue,
  type PathStep,
  type ValueNode,
} from '../model/ValueTree';
import { isXmlChar } from './XmlNames';
import { scanXml } from './XmlScanner';

/**
 * Every name the library sees gets this mark in front: it never meets `__proto__` or
 * `constructor` (which it refuses outright), and no name of the document can start with
 * it. Removed when the tree is built.
 */
const MARK = '~';

/** One node of the library's ordered output: a single key, plus `:@` for attributes. */
type OrderedNode = Record<string, unknown>;

const PREDEFINED: Readonly<Record<string, string>> = {
  lt: '<',
  gt: '>',
  amp: '&',
  quot: '"',
  apos: "'",
};

const VALIDATOR_REASONS: Readonly<Record<string, SourceIssueReason>> = {
  InvalidTag: 'xml-tag',
  InvalidAttr: 'xml-attribute',
  InvalidChar: 'xml-character',
};

/**
 * Reads XML with `fast-xml-parser` and the convention of spec § 9: attributes as `@name`,
 * the text of an element with attributes or children as `#text`, a repeated element as an
 * array, an empty element as `null`, the root kept as the only key. The validator runs
 * first (the parser alone forgives `<a><b></a>`); entities are never expanded by the
 * library: Zap decodes the five predefined ones and character references itself.
 */
export class XmlReader implements FormatReader<XmlReadOptions> {
  constructor(private readonly limits: DataLimits = DATA_LIMITS) {}

  read(source: string, options: XmlReadOptions): ReadResult {
    const scan = scanXml(source, this.limits);
    const lines = new LineIndex(scan.text);
    // fast-xml-validator is a separate package; the validator bundled with 5.12.1 is the one
    // D-065 § 2 accepted.
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    const validation = XMLValidator.validate(scan.text, { allowBooleanAttributes: false });
    if (validation !== true) {
      throw new DataError('invalid-source', {
        reason: VALIDATOR_REASONS[validation.err.code] ?? 'xml-structure',
        // An empty document has no column.
        position: {
          line: Number.isFinite(validation.err.line) ? validation.err.line : 1,
          column: Number.isFinite(validation.err.col) ? validation.err.col : 1,
        },
      });
    }
    const parser = new XMLParser({
      preserveOrder: true,
      ignoreAttributes: false,
      attributeNamePrefix: '',
      transformTagName: (name: string) => MARK + name,
      transformAttributeName: (name: string) => MARK + name,
      processEntities: false,
      parseTagValue: false,
      parseAttributeValue: false,
      trimValues: false,
      ignoreDeclaration: false,
      ignorePiTags: false,
      textNodeName: '#text',
      commentPropName: '#comment',
      cdataPropName: '#cdata',
      maxNestedTags: this.limits.maxDepth + 1,
    });
    const nodes = parser.parse(scan.text) as OrderedNode[];
    const losses = new LossLog();
    if (scan.doctype) losses.add('xml-doctype');
    const walk = new XmlWalk(options, losses, scan.text, lines);
    const tree = walk.document(nodes);
    if (walk.comments > 0) losses.add('comments-dropped', { count: walk.comments });
    return { tree, losses: losses.list(), stats: { elements: scan.elements } };
  }
}

/** A piece of the text of an element. */
interface TextPart {
  readonly text: string;
  readonly cdata: boolean;
}

const XML_SPACES = ' \t\n\r';

function isXmlSpace(text: string): boolean {
  for (const char of text) if (!XML_SPACES.includes(char)) return false;
  return true;
}

/** The run joined, its spaces trimmed at both ends, but never those of a CDATA section. */
function trimRun(run: readonly TextPart[]): string {
  const text = run.map((part) => part.text).join('');
  const edge = (parts: readonly TextPart[]): number => {
    let length = 0;
    for (const part of parts) {
      if (part.cdata) break;
      length += part.text.length;
    }
    return length;
  };
  const lead = edge(run);
  const trail = edge([...run].reverse());
  let start = 0;
  while (start < lead && XML_SPACES.includes(text.charAt(start))) start += 1;
  let end = text.length;
  while (end > start && end > text.length - trail && XML_SPACES.includes(text.charAt(end - 1))) {
    end -= 1;
  }
  return text.slice(start, end);
}

/** The tag of an ordered node: its one key that is not `:@`. */
function tagOf(node: OrderedNode): string {
  return Object.keys(node).find((key) => key !== ':@') ?? '';
}

function nameOf(tag: string): string {
  let start = 0;
  while (tag.startsWith(MARK, start)) start += MARK.length;
  return tag.slice(start);
}

class XmlWalk {
  comments = 0;

  constructor(
    private readonly options: XmlReadOptions,
    private readonly losses: LossLog,
    private readonly text: string,
    private readonly lines: LineIndex,
  ) {}

  document(nodes: readonly OrderedNode[]): ValueNode {
    const entries: JsonMember[] = [];
    for (const node of nodes) {
      const tag = tagOf(node);
      if (tag === '#comment') this.comments += 1;
      else if (tag.startsWith('?')) this.instruction(tag);
      else if (tag.startsWith(MARK)) {
        const name = nameOf(tag);
        entries.push(member(name, this.element(node, tag, [name])));
      }
    }
    return objectValue(entries);
  }

  private instruction(tag: string): void {
    if (tag !== '?xml') this.losses.add('xml-processing-instruction', { item: tag.slice(1) });
  }

  private element(node: OrderedNode, tag: string, path: readonly PathStep[]): ValueNode {
    const children = (node[tag] ?? []) as OrderedNode[];
    const entries: JsonMember[] = [];
    const attributes = (node[':@'] ?? {}) as Record<string, string>;
    for (const key of Object.keys(attributes)) {
      this.losses.add('xml-attributes');
      entries.push(member(`@${nameOf(key)}`, this.value(this.decode(String(attributes[key])))));
    }
    const groups = new Map<string, ValueNode[]>();
    // Text runs: what lies between two child elements, comments and instructions left out.
    const runs: TextPart[][] = [[]];
    const texts = (): TextPart[] => runs[runs.length - 1] ?? [];
    for (const child of children) {
      const childTag = tagOf(child);
      if (childTag === '#text') {
        texts().push({ text: this.decode(String(child['#text'])), cdata: false });
      } else if (childTag === '#cdata') {
        const parts = (child['#cdata'] ?? []) as OrderedNode[];
        const text = parts
          .map((part) => (typeof part['#text'] === 'string' ? part['#text'] : ''))
          .join('');
        texts().push({ text, cdata: true });
      } else if (childTag === '#comment') {
        this.comments += 1;
      } else if (childTag.startsWith('?')) {
        this.instruction(childTag);
      } else {
        const name = nameOf(childTag);
        const values = groups.get(name) ?? [];
        values.push(this.element(child, childTag, [...path, name]));
        groups.set(name, values);
        runs.push([]);
      }
    }
    const text = this.joinTexts(runs, groups.size > 0);
    if (entries.length === 0 && groups.size === 0) {
      return text === '' ? nullValue() : this.value(text);
    }
    for (const [name, values] of groups) {
      const single = values.length === 1 && !this.options.alwaysArray ? values[0] : undefined;
      entries.push(member(name, single ?? arrayValue(values)));
    }
    if (text !== '') {
      if (groups.size > 0) this.losses.add('xml-mixed-content', { where: pathText(path) });
      entries.push(member('#text', this.value(text)));
    }
    return objectValue(entries);
  }

  /**
   * The text of an element: the pieces of each run (text and CDATA) joined as they are,
   * spaces trimmed only at the ends of the run and never inside a CDATA section, unless
   * « Garder les espaces ». Runs of spaces between child elements are layout and dropped;
   * the runs left (mixed content, reported) are joined with a space.
   */
  private joinTexts(runs: readonly (readonly TextPart[])[], hasChildren: boolean): string {
    const kept: string[] = [];
    for (const run of runs) {
      const layout = run.every((part) => !part.cdata && isXmlSpace(part.text));
      if (run.length === 0 || (hasChildren && layout)) continue;
      const text = this.options.keepWhitespace
        ? run.map((part) => part.text).join('')
        : trimRun(run);
      if (text !== '') kept.push(text);
    }
    return kept.join(this.options.keepWhitespace ? '' : ' ');
  }

  private value(text: string): ValueNode {
    if (!this.options.guessTypes) return stringValue(text);
    const { value, type } = guessValue(text);
    if (type !== undefined) this.losses.add('type-guessed', { breakdown: type });
    return value;
  }

  /** Decodes the five predefined entities and character references; anything else is refused. */
  private decode(raw: string): string {
    if (!raw.includes('&')) return raw;
    return raw.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[^\s&;]+);/g, (whole, body: string) => {
      if (body.startsWith('#')) {
        const code = body.startsWith('#x')
          ? Number.parseInt(body.slice(2), 16)
          : Number.parseInt(body.slice(1), 10);
        if (!isXmlChar(code)) throw this.fault('xml-character', whole);
        return String.fromCodePoint(code);
      }
      const known = PREDEFINED[body];
      if (known === undefined) throw this.fault('xml-unknown-entity', whole);
      return known;
    });
  }

  private fault(reason: SourceIssueReason, found: string): DataError {
    const at = Math.max(0, this.text.indexOf(found));
    return new DataError('invalid-source', { reason, position: this.lines.at(at), name: found });
  }
}
