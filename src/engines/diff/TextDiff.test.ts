import { timeLimit } from '../../test-timing';
import {
  DEFAULT_DIFF_OPTIONS,
  TextDiffer,
  type DiffBlock,
  type DiffLine,
  type TextDiff,
} from './TextDiff';

const differ = new TextDiffer();

/** A block as one short line per side: `=a|b`, `-x|+y`… for readable expectations. */
function shape(diff: TextDiff): string[] {
  return diff.blocks.map((block: DiffBlock) =>
    block.kind === 'same'
      ? `=${block.old.map((line) => line.text).join('|')}`
      : `-${block.old.map((line) => line.text).join('|')} +${block.new.map((line) => line.text).join('|')}`,
  );
}

describe('TextDiffer, lines', () => {
  it('finds two equal texts identical', () => {
    const diff = differ.diff('a\nb\n', 'a\nb\n');
    expect(diff.identical).toBe(true);
    expect(shape(diff)).toEqual(['=a|b']);
    expect(diff.stats).toEqual({ added: 0, removed: 0, changed: 0, unchanged: 2 });
  });

  it('finds nothing at all in two empty texts', () => {
    const diff = differ.diff('', '');
    expect(diff.identical).toBe(true);
    expect(diff.blocks).toEqual([]);
  });

  it('gives the added, removed and changed lines, numbered in their text', () => {
    const diff = differ.diff('one\ntwo\nthree\nfour', 'one\n2\nthree\nfour\nfive');
    expect(shape(diff)).toEqual(['=one', '-two +2', '=three|four', '- +five']);
    expect(diff.stats).toEqual({ added: 1, removed: 0, changed: 1, unchanged: 3 });
    expect(diff.identical).toBe(false);
    const last = diff.blocks[3];
    expect(last?.new[0]).toMatchObject({ number: 5, text: 'five' });
    const same = diff.blocks[2];
    expect(same?.old.map((line) => line.number)).toEqual([3, 4]);
    expect(same?.new.map((line) => line.number)).toEqual([3, 4]);
  });

  it('counts the lines of a change beyond its pairs as removed or added', () => {
    const diff = differ.diff('a\nb\nc\nz', 'a\nx\nz');
    expect(shape(diff)).toEqual(['=a', '-b|c +x', '=z']);
    expect(diff.stats).toEqual({ added: 0, removed: 1, changed: 1, unchanged: 2 });
  });

  it('reads Windows and old Mac line ends as line ends', () => {
    expect(differ.diff('a\r\nb\r\n', 'a\nb\n').identical).toBe(true);
    expect(shape(differ.diff('a\rb', 'a\nc'))).toEqual(['=a', '-b +c']);
  });

  it('sees a missing line end at the end of a text as a change of its last line', () => {
    const diff = differ.diff('a\nb\n', 'a\nb');
    expect(shape(diff)).toEqual(['=a', '-b +b']);
    expect(diff.finalNewline).toEqual({ old: true, new: false });
  });
});

/** The two texts again, from the blocks alone: a diff must lose nothing. */
function rebuilt(diff: TextDiff): { old: string; new: string } {
  const side = (key: 'old' | 'new'): string =>
    diff.blocks.flatMap((block) => block[key].map((line) => line.text)).join('\n');
  return { old: side('old'), new: side('new') };
}

function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

describe('TextDiffer, 10 000 lines', () => {
  const next = random(3);
  const base = Array.from({ length: 10_000 }, (_, i) => `line ${String(i)} ${String(next())}`);

  it.each([
    [
      'a few hundred edits here and there',
      base.flatMap((line, i) => (i % 37 === 0 ? [`${line} changed`, 'added'] : [line])),
    ],
    ['every line reversed', [...base].reverse()],
    ['nothing in common', base.map((line) => `other ${line}`)],
    [
      'the same few lines shuffled',
      base.map(() => ['{', '}', '', '  return x;', 'end'][Math.floor(next() * 5)] ?? ''),
    ],
  ])('compares two texts with %s, quickly and losing nothing', (_name, lines) => {
    const oldText = base.join('\n');
    const newText = lines.join('\n');
    const started = performance.now();
    const diff = differ.diff(oldText, newText);
    expect(performance.now() - started).toBeLessThan(timeLimit(1000));
    expect(rebuilt(diff)).toEqual({ old: oldText, new: newText });
  });

  it('still finds the least edits on a common case', () => {
    const lines = base.flatMap((line, i) => (i % 37 === 0 ? [`${line} changed`, 'added'] : [line]));
    const { stats } = differ.diff(base.join('\n'), lines.join('\n'));
    // 271 lines changed, each followed by one added.
    expect(stats).toEqual({ added: 271, removed: 0, changed: 271, unchanged: 10_000 - 271 });
  });
});

/** The parts of the first changed pair, changed ones in brackets: `the [brown] fox`. */
function marked(diff: TextDiff): [string, string] | undefined {
  const block = diff.blocks.find((candidate) => candidate.kind === 'change');
  const show = (line: DiffLine | undefined): string =>
    line?.parts?.map((part) => (part.changed ? `[${part.text}]` : part.text)).join('') ?? '-';
  return block === undefined ? undefined : [show(block.old[0]), show(block.new[0])];
}

describe('TextDiffer, inside changed lines', () => {
  it('marks the words that changed', () => {
    expect(marked(differ.diff('the quick brown fox', 'the quick red fox'))).toEqual([
      'the quick [brown] fox',
      'the quick [red] fox',
    ]);
  });

  it('marks a run of changed words as one, spaces between them included', () => {
    expect(marked(differ.diff('a brown fox jumps', 'a red cat jumps'))).toEqual([
      'a [brown fox] jumps',
      'a [red cat] jumps',
    ]);
  });

  it('marks letters instead of words when asked', () => {
    const letters = new TextDiffer({ ...DEFAULT_DIFF_OPTIONS, granularity: 'char' });
    expect(marked(letters.diff('color: grey;', 'colour: gray;'))).toEqual([
      'color: gr[e]y;',
      'colo[u]r: gr[a]y;',
    ]);
  });

  it('marks nothing inside lines that have little in common: the whole line changed', () => {
    expect(marked(differ.diff('foo(1)', 'bar(2)'))).toEqual(['-', '-']);
    const diff = differ.diff('same\nold', 'same\nnew\nadded');
    expect(diff.blocks[1]?.new[1]?.parts).toBeUndefined();
  });

  it('marks neither spaces nor case when they are ignored', () => {
    const lenient = new TextDiffer({ ...DEFAULT_DIFF_OPTIONS, ignoreWhitespace: true });
    expect(marked(lenient.diff('if (a  ==  b) {', 'if (a==c) {'))).toEqual([
      'if (a  ==  [b]) {',
      'if (a==[c]) {',
    ]);
    const anyCase = new TextDiffer({ ...DEFAULT_DIFF_OPTIONS, ignoreCase: true });
    expect(marked(anyCase.diff('Hello World, hi', 'hello there, hi'))).toEqual([
      'Hello [World], hi',
      'hello [there], hi',
    ]);
  });

  it('leaves very long lines whole', () => {
    const long = 'word '.repeat(5000);
    expect(marked(differ.diff(`${long}a`, `${long}b`))).toEqual(['-', '-']);
  });
});

describe('TextDiffer, options', () => {
  const OLD = 'function f(a,b) {\n  return a+b;\n}\n';
  const NEW = 'function f(a, b) {\n\treturn a + b;   \n}';

  it('ignores spaces, tabs, indentation and the last line end when asked', () => {
    expect(differ.diff(OLD, NEW).stats.changed).toBe(3);
    const lenient = new TextDiffer({ ...DEFAULT_DIFF_OPTIONS, ignoreWhitespace: true });
    const diff = lenient.diff(OLD, NEW);
    expect(diff.identical).toBe(true);
    // The same lines keep their own text on each side.
    expect(diff.blocks[0]?.new[1]?.text).toBe('\treturn a + b;   ');
  });

  it('ignores the case of letters when asked, accents included', () => {
    expect(differ.diff('Élan\nB', 'élan\nb').identical).toBe(false);
    const lenient = new TextDiffer({ ...DEFAULT_DIFF_OPTIONS, ignoreCase: true });
    expect(lenient.diff('Élan\nB', 'élan\nb').identical).toBe(true);
    expect(lenient.diff('a b', 'ab').identical).toBe(false);
  });
});
