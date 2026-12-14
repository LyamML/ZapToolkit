import type { ClassItem, ExplainNode } from '../../engines/regex/RegexExplainer';
import type { texts } from './texts';

type Texts = (typeof texts)['en'];

/** `U+00E9`, as Unicode writes a code point. */
function codeOf(code: number): string {
  return `U+${code.toString(16).toUpperCase().padStart(4, '0')}`;
}

/** One character, a whole emoji included. */
function isOneCharacter(text: string): boolean {
  return String.fromCodePoint(text.codePointAt(0) ?? 0) === text;
}

function capitalize(sentence: string): string {
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

function propertyText(property: string, negated: boolean, t: Texts): string {
  const names: Readonly<Record<string, string>> = t.explain.properties;
  const known = names[property];
  if (known === undefined) return t.explain.property(property, negated);
  return negated ? t.explain.notProperty(known) : known;
}

function itemText(item: ClassItem, t: Texts): string {
  switch (item.kind) {
    case 'char':
      return t.explain.char(item.char);
    case 'range':
      return t.explain.range(item.from, item.to);
    case 'class-escape':
      return t.explain.classEscapes[item.class];
    case 'special':
      return t.explain.specials[item.name];
    case 'property':
      return propertyText(item.property, item.negated, t);
  }
}

/** What a piece of a pattern does, as one sentence of plain language. */
export function sentenceOf(node: ExplainNode, flags: string, t: Texts): string {
  const e = t.explain;
  let sentence: string;
  switch (node.kind) {
    case 'literal':
      sentence = e.literal(node.text, isOneCharacter(node.text), flags.includes('i'));
      break;
    case 'any':
      sentence = e.any(node.dotAll);
      break;
    case 'start':
      sentence = e.start(node.multiline);
      break;
    case 'end':
      sentence = e.end(node.multiline);
      break;
    case 'word-boundary':
      sentence = e.wordBoundary;
      break;
    case 'not-word-boundary':
      sentence = e.notWordBoundary;
      break;
    case 'class-escape':
      sentence = e.classEscapes[node.class];
      break;
    case 'special':
      sentence =
        node.name === 'control'
          ? `${e.specials.control} (${codeOf(node.code)})`
          : e.specials[node.name];
      break;
    case 'code-point':
      sentence = e.codePoint(node.char, codeOf(node.code));
      break;
    case 'property':
      sentence = propertyText(node.property, node.negated, t);
      break;
    case 'class':
      sentence =
        node.items === null
          ? e.set(node.negated)
          : node.items.length === 0
            ? e.emptyClass(node.negated)
            : e.among(node.items.map((item) => itemText(item, t)).join(', '), node.negated);
      break;
    case 'group':
      sentence =
        node.group === 'capture'
          ? e.captureGroup(node.number ?? 0, node.name)
          : node.group === 'modifiers'
            ? e.modifiers(node.add ?? '', node.remove ?? '')
            : e.groups[node.group];
      break;
    case 'quantifier':
      sentence = e.quantifier(node.min, node.max, node.lazy);
      break;
    case 'alternation':
      sentence = e.alternation;
      break;
    case 'backreference':
      sentence = e.backreference(
        node.name === undefined ? e.groupNumber(node.number ?? 0) : e.groupName(node.name),
      );
      break;
  }
  return capitalize(sentence);
}
