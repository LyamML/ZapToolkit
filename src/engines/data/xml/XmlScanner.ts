import { LineIndex } from '../../json/LineIndex';
import { DataError } from '../DataError';
import type { DataLimits } from '../DataLimits';

export interface XmlScan {
  /** The text with its DOCTYPE blanked out (line breaks kept, so positions stay right). */
  readonly text: string;
  readonly doctype: boolean;
  readonly elements: number;
}

/**
 * One linear pass over an XML text before any library sees it (spec E7, § 5): a DOCTYPE in
 * the prolog is blanked out, never read, so no entity can be expanded and nothing loaded;
 * one that declares entities is refused; a DOCTYPE anywhere else is refused. Elements are
 * counted and their depth measured, quoted attribute values, comments, CDATA sections and
 * processing instructions skipped.
 * @throws DataError `xml-entities`, `too-deep`, `too-many-elements`, `invalid-source`.
 */
export function scanXml(
  source: string,
  limits: Pick<DataLimits, 'maxDepth' | 'maxElements'>,
): XmlScan {
  const doctype = findDoctype(source);
  const text = withoutLateDeclaration(
    doctype === undefined ? source : blank(source, doctype.start, doctype.end),
  );
  let depth = 0;
  let elements = 0;
  let index = text.indexOf('<');
  while (index !== -1 && index < text.length) {
    if (text.startsWith('<!--', index)) {
      index = after(text, '-->', index + 4);
    } else if (text.startsWith('<![CDATA[', index)) {
      index = after(text, ']]>', index + 9);
    } else if (text.startsWith('<?', index)) {
      index = after(text, '?>', index + 2);
    } else if (text.startsWith('<!', index)) {
      throw new DataError('invalid-source', {
        reason: 'xml-structure',
        position: new LineIndex(text).at(index),
      });
    } else if (text.startsWith('</', index)) {
      depth = Math.max(0, depth - 1);
      index = after(text, '>', index + 2);
    } else {
      const end = tagEnd(text, index + 1);
      if (depth === 0 && elements > 0) {
        // A second root element: the validator lets it through.
        throw new DataError('invalid-source', {
          reason: 'xml-structure',
          position: new LineIndex(text).at(index),
        });
      }
      elements += 1;
      if (elements > limits.maxElements) {
        throw new DataError('too-many-elements', { limit: limits.maxElements });
      }
      if (text[end - 1] !== '/') {
        depth += 1;
        if (depth > limits.maxDepth) throw new DataError('too-deep', { limit: limits.maxDepth });
      }
      index = end + 1;
    }
    const next = text.indexOf('<', index);
    if (depth === 0 && elements > 0)
      refuseTextAfterRoot(text, index, next === -1 ? text.length : next);
    index = next;
  }
  return { text, doctype: doctype !== undefined, elements };
}

/** Text after the root element: the validator lets `<a/>junk` through. */
function refuseTextAfterRoot(text: string, from: number, to: number): void {
  for (let at = from; at < to; at += 1) {
    if (!XML_SPACE.has(text.charAt(at))) {
      throw new DataError('invalid-source', {
        reason: 'xml-structure',
        position: new LineIndex(text).at(at),
      });
    }
  }
}

const XML_SPACE = new Set([' ', '\t', '\n', '\r']);

/**
 * A declaration after blank lines, blanked out: the validator wants it at the very start,
 * and it says nothing Zap needs (the text is already decoded).
 */
function withoutLateDeclaration(text: string): string {
  let start = 0;
  while (start < text.length && XML_SPACE.has(text.charAt(start))) start += 1;
  if (start === 0 || !text.startsWith('<?xml', start)) return text;
  const end = text.indexOf('?>', start);
  return end === -1 ? text : blank(text, start, end + 2);
}

/** The index after `marker`, searched from `from`; the end of the text if it is missing. */
function after(text: string, marker: string, from: number): number {
  const at = text.indexOf(marker, from);
  return at === -1 ? text.length : at + marker.length;
}

/** The index of the `>` that ends a start tag, quoted attribute values skipped. */
function tagEnd(text: string, from: number): number {
  let index = from;
  while (index < text.length) {
    const char = text[index];
    if (char === '"' || char === "'") {
      const close = text.indexOf(char, index + 1);
      index = close === -1 ? text.length : close + 1;
    } else if (char === '>') {
      return index;
    } else {
      index += 1;
    }
  }
  return text.length;
}

/** The DOCTYPE of the prolog (after the declaration, comments and instructions), if any. */
function findDoctype(text: string): { start: number; end: number } | undefined {
  let index = 0;
  for (;;) {
    while (index < text.length && /\s/.test(text[index] ?? '')) index += 1;
    if (text.charCodeAt(index) === 0xfeff) {
      index += 1;
    } else if (text.startsWith('<?', index)) {
      index = after(text, '?>', index + 2);
    } else if (text.startsWith('<!--', index)) {
      index = after(text, '-->', index + 4);
    } else {
      break;
    }
  }
  if (!text.startsWith('<!DOCTYPE', index)) return undefined;
  const start = index;
  let inSubset = false;
  index += '<!DOCTYPE'.length;
  while (index < text.length) {
    const char = text[index];
    if (char === '"' || char === "'") {
      const close = text.indexOf(char, index + 1);
      index = close === -1 ? text.length : close + 1;
      continue;
    }
    if (inSubset && text.startsWith('<!--', index)) {
      index = after(text, '-->', index + 4);
      continue;
    }
    if (inSubset && text.startsWith('<!ENTITY', index)) {
      throw new DataError('xml-entities');
    }
    if (char === '[') inSubset = true;
    else if (char === ']') inSubset = false;
    else if (char === '>' && !inSubset) return { start, end: index + 1 };
    index += 1;
  }
  throw new DataError('invalid-source', {
    reason: 'xml-structure',
    position: new LineIndex(text).at(start),
  });
}

/** Spaces in place of a range, its line breaks kept. */
function blank(text: string, start: number, end: number): string {
  return text.slice(0, start) + text.slice(start, end).replace(/[^\r\n]/g, ' ') + text.slice(end);
}
