import type { JsonArray, JsonMember, JsonObject } from '../../json/JsonNode';
import { compareKeys } from '../../json/JsonPrinter';
import { isHidden } from '../../codegen/LiteralEscaper';
import { DATA_LIMITS, type DataLimits } from '../DataLimits';
import { eol, type YamlWriteOptions } from '../DataOptions';
import type { FormatWriter, WriteResult } from '../FormatWriter';
import { LossLog } from '../model/Loss';
import { utf16Escape, type ValueNode } from '../model/ValueTree';
import { OutputBuffer } from '../text/OutputBuffer';

/** A text that YAML reads back as the same text without quotes (block context). */
const PLAIN = /^[\p{L}_][\p{L}\p{N}_ .\-/()@:]*$/u;

/** Words some reader would take for a boolean or a null (YAML 1.1 included): quoted. */
const RESERVED = new Set(['true', 'false', 'yes', 'no', 'on', 'off', 'y', 'n', 'null', '~']);

/** The longest key YAML reads without `?` (YAML 1.2, § 7.4.2). */
const MAX_IMPLICIT_KEY = 1024;

/** Line width of « Retour à la ligne des longs textes ». */
const FOLD_WIDTH = 80;

const NAMED_ESCAPES: Readonly<Record<string, string>> = {
  '\\': '\\\\',
  '"': '\\"',
  '\n': '\\n',
  '\t': '\\t',
  '\r': '\\r',
};

/** A text written without quotes only when nothing could read it as something else. */
export function isPlainSafe(text: string): boolean {
  return (
    PLAIN.test(text) &&
    !text.endsWith(' ') &&
    !text.endsWith(':') &&
    !text.includes(': ') &&
    !text.includes(' #') &&
    !RESERVED.has(text.toLowerCase())
  );
}

/** A double-quoted YAML string: escapes for quotes, line breaks and hidden characters. */
export function doubleQuoted(text: string): string {
  let out = '"';
  for (const char of text) {
    const named = NAMED_ESCAPES[char];
    if (named !== undefined) {
      out += named;
    } else if (isHidden(char) && char !== ' ') {
      const code = char.codePointAt(0) ?? 0;
      out += code > 0xffff ? `\\U${code.toString(16).padStart(8, '0')}` : utf16Escape(char);
    } else {
      out += char;
    }
  }
  return `${out}"`;
}

/** The text without its final line breaks; a loop, as `/\n+$/` takes quadratic time. */
function withoutTrailingBreaks(text: string): string {
  let end = text.length;
  while (end > 0 && text.charCodeAt(end - 1) === 0x0a) end -= 1;
  return text.slice(0, end);
}

/** Whether a text with line breaks can be a literal block (`|`): nothing YAML would change. */
function isLiteralSafe(text: string): boolean {
  if (!text.includes('\n') || text.includes('\r')) return false;
  const lines = withoutTrailingBreaks(text).split('\n');
  const first = lines[0] ?? '';
  if (first === '' || /^\s/.test(first)) return false;
  for (const line of lines) {
    if (line !== '' && line.trim() === '') return false;
    for (const char of line) {
      if (char !== '\t' && char !== ' ' && isHidden(char)) return false;
    }
  }
  return true;
}

/** Whether a long one-line text can be folded (`>-`) at its spaces without change. */
function isFoldable(text: string): boolean {
  if (text.length <= FOLD_WIDTH || !text.includes(' ')) return false;
  if (text !== text.trim() || text.includes('  ') || /[\t\n\r]/.test(text)) return false;
  for (const char of text) {
    if (char !== ' ' && isHidden(char)) return false;
  }
  return true;
}

/**
 * Writes the common tree as block YAML (spec § 2.4): keys in their order (or sorted),
 * lists indented under their key, texts without quotes only when they cannot be read as
 * anything else (`"yes"`, `"123"`, `"null"` stay quoted), hidden characters escaped,
 * texts with line breaks as literal blocks, numbers exactly as read. Written by Zap rather
 * than by the `yaml` library: the numbers keep their text and no library is loaded to write.
 */
export class YamlWriter implements FormatWriter<YamlWriteOptions> {
  constructor(private readonly limits: DataLimits = DATA_LIMITS) {}

  write(tree: ValueNode, options: YamlWriteOptions): WriteResult {
    const losses = new LossLog();
    const run = new YamlRun(options, new OutputBuffer(this.limits.maxOutputBytes), losses);
    run.root(tree);
    return { text: run.text(), losses: losses.list() };
  }
}

class YamlRun {
  private readonly unit: string;
  private readonly lineEnd: string;

  constructor(
    private readonly options: YamlWriteOptions,
    private readonly out: OutputBuffer,
    private readonly losses: LossLog,
  ) {
    this.unit = ' '.repeat(options.indent);
    this.lineEnd = eol(options.lineEnding);
  }

  text(): string {
    return this.out.toString();
  }

  root(node: ValueNode): void {
    if (isFilledObject(node)) this.mapping(node, '', '');
    else if (isFilledArray(node)) this.sequence(node, '', '');
    else this.scalar('', node, '');
  }

  private line(text: string): void {
    this.out.push(text, this.lineEnd);
  }

  private entries(node: JsonObject): readonly JsonMember[] {
    return this.options.sortKeys
      ? [...node.entries].sort((a, b) => compareKeys(a.key, b.key))
      : node.entries;
  }

  /** A mapping whose first line starts with `lead` (`- ` in a list), the others with `indent`. */
  private mapping(node: JsonObject, lead: string, indent: string): void {
    this.entries(node).forEach((entry, index) => {
      const written = key(entry.key);
      const start = index === 0 ? lead : indent;
      let head = `${start}${written}:`;
      if (written.length > MAX_IMPLICIT_KEY) {
        // Past 1 024 characters a key must be explicit: `? key`, then `: value`.
        this.line(`${start}? ${written}`);
        head = `${indent}:`;
      }
      const value = entry.value;
      const inner = indent + this.unit;
      if (isFilledObject(value)) {
        this.line(head);
        this.mapping(value, inner, inner);
      } else if (isFilledArray(value)) {
        this.line(head);
        this.sequence(value, inner, inner);
      } else {
        this.scalar(`${head} `, value, indent);
      }
    });
  }

  private sequence(node: JsonArray, lead: string, indent: string): void {
    node.items.forEach((item, index) => {
      const dash = `${index === 0 ? lead : indent}- `;
      const inner = `${indent}  `;
      if (isFilledObject(item)) this.mapping(item, dash, inner);
      else if (isFilledArray(item)) this.sequence(item, dash, inner);
      else this.scalar(dash, item, indent);
    });
  }

  /** A value after `head`; a block text puts its lines under `indent` plus one level. */
  private scalar(head: string, node: ValueNode, indent: string): void {
    if (node.kind === 'string') {
      const inner = indent + this.unit;
      if (isLiteralSafe(node.value)) {
        this.literal(head, node.value, inner);
        return;
      }
      if (this.options.foldLongText && isFoldable(node.value)) {
        this.line(`${head}>-`);
        for (const part of fold(node.value)) this.line(inner + part);
        return;
      }
    }
    if (node.kind === 'number' && !Number.isFinite(Number(node.raw))) {
      this.losses.add('number-too-large', { item: node.raw });
    }
    this.line(head + inline(node));
  }

  private literal(head: string, text: string, inner: string): void {
    const body = withoutTrailingBreaks(text);
    const trailing = text.length - body.length;
    this.line(`${head}${trailing === 0 ? '|-' : trailing === 1 ? '|' : '|+'}`);
    for (const part of body.split('\n')) this.line(part === '' ? '' : inner + part);
    for (let extra = 1; extra < trailing; extra += 1) this.line('');
  }
}

function isFilledObject(node: ValueNode): node is JsonObject {
  return node.kind === 'object' && node.entries.length > 0;
}

function isFilledArray(node: ValueNode): node is JsonArray {
  return node.kind === 'array' && node.items.length > 0;
}

function key(text: string): string {
  return isPlainSafe(text) ? text : doubleQuoted(text);
}

function inline(node: ValueNode): string {
  switch (node.kind) {
    case 'string':
      return isPlainSafe(node.value) ? node.value : doubleQuoted(node.value);
    case 'number':
      return node.raw;
    case 'boolean':
      return node.value ? 'true' : 'false';
    case 'null':
      return 'null';
    case 'object':
      return '{}';
    case 'array':
      return '[]';
  }
}

/** Lines of at most {@link FOLD_WIDTH} characters, cut at spaces. */
function fold(text: string): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of text.split(' ')) {
    if (current !== '' && current.length + 1 + word.length > FOLD_WIDTH) {
      lines.push(current);
      current = word;
    } else {
      current = current === '' ? word : `${current} ${word}`;
    }
  }
  lines.push(current);
  return lines;
}
