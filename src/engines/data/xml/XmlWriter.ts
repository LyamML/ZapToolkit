import { isHidden } from '../../codegen/LiteralEscaper';
import type { JsonMember } from '../../json/JsonNode';
import { codePointName, DataError } from '../DataError';
import { DATA_LIMITS, type DataLimits } from '../DataLimits';
import { eol, type XmlWriteOptions } from '../DataOptions';
import type { FormatWriter, WriteResult } from '../FormatWriter';
import { LossLog } from '../model/Loss';
import { pathText, type PathStep, type ValueNode } from '../model/ValueTree';
import { OutputBuffer } from '../text/OutputBuffer';
import { isXmlChar, xmlName } from './XmlNames';

const TEXT_ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '\r': '&#13;',
};

const ATTRIBUTE_ESCAPES: Readonly<Record<string, string>> = {
  ...TEXT_ESCAPES,
  '"': '&quot;',
  '\t': '&#9;',
  '\n': '&#10;',
};

/**
 * Writes the common tree as XML with the convention of spec § 9: a single key whose value
 * is not an array becomes the root, anything else is wrapped in the root element of the
 * settings; `@x` keys are attributes, `#text` the text, arrays repeated elements, `null` an
 * empty element. Names that XML refuses are made valid and reported; `& < >` are escaped,
 * hidden characters written as references, characters XML 1.0 forbids refused (E9).
 */
export class XmlWriter implements FormatWriter<XmlWriteOptions> {
  constructor(private readonly limits: DataLimits = DATA_LIMITS) {}

  write(tree: ValueNode, options: XmlWriteOptions): WriteResult {
    const losses = new LossLog();
    const run = new XmlRun(options, new OutputBuffer(this.limits.maxOutputBytes), losses);
    if (options.declaration) run.line('', '<?xml version="1.0" encoding="UTF-8"?>');
    const only = tree.kind === 'object' && tree.entries.length === 1 ? tree.entries[0] : undefined;
    if (only !== undefined && only.value.kind !== 'array') {
      run.element(only.key, only.value, 0, [only.key]);
    } else {
      run.element(options.rootName.trim() === '' ? 'root' : options.rootName, tree, 0, []);
    }
    return { text: run.text(), losses: losses.list() };
  }
}

class XmlRun {
  private readonly unit: string;
  private readonly lineEnd: string;

  constructor(
    options: XmlWriteOptions,
    private readonly out: OutputBuffer,
    private readonly losses: LossLog,
  ) {
    this.unit =
      options.indent === 'minify'
        ? ''
        : options.indent === 'tab'
          ? '\t'
          : ' '.repeat(options.indent);
    this.lineEnd = options.indent === 'minify' ? '' : eol(options.lineEnding);
  }

  text(): string {
    return this.out.toString();
  }

  line(indent: string, text: string): void {
    this.out.push(indent, text, this.lineEnd);
  }

  private name(key: string): string {
    const name = xmlName(key);
    if (name !== key) this.losses.add('xml-name-sanitized', { item: key, where: name });
    return name;
  }

  /** An attribute name not yet used on its element: `a_b`, then `a_b_2` (reported). */
  private uniqueName(name: string, used: Set<string>): string {
    let unique = name;
    for (let suffix = 2; used.has(unique); suffix += 1) unique = `${name}_${String(suffix)}`;
    if (unique !== name) this.losses.add('duplicate-key', { item: name, where: unique });
    used.add(unique);
    return unique;
  }

  element(key: string, node: ValueNode, depth: number, path: readonly PathStep[]): void {
    const name = this.name(key);
    const indent = this.unit.repeat(depth);
    if (isEmptyValue(node)) {
      const where = pathText(path);
      this.losses.add('xml-empty-value', where === '' ? {} : { where });
    }
    if (node.kind === 'array') {
      if (node.items.length === 0) {
        this.line(indent, `<${name}/>`);
        return;
      }
      if (typeof path[path.length - 1] === 'number') {
        this.losses.add('xml-array-item', { where: pathText(path) });
      }
      this.line(indent, `<${name}>`);
      node.items.forEach((item, index) => {
        this.element('item', item, depth + 1, [...path, index]);
      });
      this.line(indent, `</${name}>`);
      return;
    }
    if (node.kind !== 'object') {
      const text = scalarText(node);
      this.line(
        indent,
        text === undefined
          ? `<${name}/>`
          : `<${name}>${escape(text, TEXT_ESCAPES, path)}</${name}>`,
      );
      return;
    }
    const attributes: string[] = [];
    const attributeNames = new Set<string>();
    const children: JsonMember[] = [];
    let text: string | undefined;
    for (const entry of node.entries) {
      const plain = scalarText(entry.value);
      const isPlain = entry.value.kind !== 'object' && entry.value.kind !== 'array';
      if (entry.key.startsWith('@') && entry.key.length > 1 && isPlain) {
        const value = escape(plain ?? '', ATTRIBUTE_ESCAPES, [...path, entry.key]);
        const attribute = this.uniqueName(this.name(entry.key.slice(1)), attributeNames);
        attributes.push(` ${attribute}="${value}"`);
      } else if (entry.key === '#text' && isPlain) {
        text = plain;
      } else {
        children.push(entry);
      }
    }
    const open = `<${name}${attributes.join('')}`;
    const content = text === undefined ? '' : escape(text, TEXT_ESCAPES, [...path, '#text']);
    if (children.length === 0) {
      this.line(indent, content === '' ? `${open}/>` : `${open}>${content}</${name}>`);
      return;
    }
    this.line(indent, `${open}>${content}`);
    for (const child of children) {
      const childPath = [...path, child.key];
      if (child.value.kind === 'array' && child.value.items.length > 0) {
        child.value.items.forEach((item, index) => {
          this.element(child.key, item, depth + 1, [...childPath, index]);
        });
      } else {
        this.element(child.key, child.value, depth + 1, childPath);
      }
    }
    this.line(indent, `</${name}>`);
  }
}

/** A value XML writes as an empty element, like all the others of its kind. */
function isEmptyValue(node: ValueNode): boolean {
  switch (node.kind) {
    case 'null':
      return true;
    case 'string':
      return node.value === '';
    case 'array':
      return node.items.length === 0;
    case 'object':
      return node.entries.length === 0;
    default:
      return false;
  }
}

function scalarText(node: ValueNode): string | undefined {
  switch (node.kind) {
    case 'string':
      return node.value;
    case 'number':
      return node.raw;
    case 'boolean':
      return node.value ? 'true' : 'false';
    default:
      return undefined;
  }
}

/**
 * Escapes a text for its place; a hidden character becomes a reference (`&#x202E;`).
 * @throws DataError `not-representable` for a character XML 1.0 does not allow (E9).
 */
function escape(
  text: string,
  escapes: Readonly<Record<string, string>>,
  path: readonly PathStep[],
): string {
  let out = '';
  for (const char of text) {
    const named = escapes[char];
    const code = char.codePointAt(0) ?? 0;
    if (named !== undefined) {
      out += named;
    } else if (!isXmlChar(code)) {
      throw new DataError('not-representable', {
        path: pathText(path),
        unrepresentable: 'xml-character',
        character: codePointName(char),
      });
    } else if (char !== ' ' && char !== '\t' && char !== '\n' && isHidden(char)) {
      out += `&#x${code.toString(16).toUpperCase()};`;
    } else {
      out += char;
    }
  }
  return out;
}
