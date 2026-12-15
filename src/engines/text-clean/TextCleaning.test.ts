import { describe, expect, it } from 'vitest';

import { NO_CLEANING, STEPS, type CleanOptions } from './CleanOptions';
import { TextCleaning } from './TextCleaning';

function clean(text: string, options: Partial<CleanOptions>): string {
  return new TextCleaning().clean(text, { ...NO_CLEANING, ...options }).text;
}

function count(text: string, options: Partial<CleanOptions>, step: string): number | undefined {
  const outcome = new TextCleaning().clean(text, { ...NO_CLEANING, ...options });
  return outcome.steps.find((found) => found.step === step)?.count;
}

describe('TextCleaning, order and size', () => {
  it('applies the steps in their documented order, whatever the options say', () => {
    const everything: CleanOptions = {
      ...NO_CLEANING,
      stripHtml: true,
      removeEmoji: true,
      removeInvisible: true,
      plainSpaces: true,
      quotes: 'curly',
      removeLineNumbers: true,
      removeBullets: true,
      rejoinHyphenated: true,
      join: 'paragraphs',
      trimStarts: true,
      trimEnds: true,
      collapseSpaces: true,
      blankLines: 'single',
      removeDuplicateLines: true,
      order: 'sort',
      addLineNumbers: true,
    };
    const outcome = new TextCleaning().clean('<p>1. x</p>', everything);
    expect(outcome.steps.map((found) => found.step)).toEqual(STEPS);
  });

  it('lets a step read what the one before it wrote', () => {
    // The tags go first, so the lines they leave are trimmed and numbered afterwards.
    expect(
      clean('<p> b </p><p> a </p>', {
        stripHtml: true,
        trimStarts: true,
        trimEnds: true,
        order: 'sort',
        addLineNumbers: true,
      }),
    ).toBe('1. a\n2. b\n');
  });

  it('keeps the line ends when no step works on the lines', () => {
    expect(clean('a\r\nb\rc\n', { plainSpaces: true })).toBe('a\r\nb\rc\n');
  });

  it('cleans a megabyte, every step on, in a moment', () => {
    const paragraph = '  • The  quick "brown" fox jumps — over the lazy dog 😀  \n';
    const text = paragraph.repeat(Math.ceil(1_000_000 / paragraph.length));
    const everything: CleanOptions = {
      ...NO_CLEANING,
      removeEmoji: true,
      plainSpaces: true,
      quotes: 'curly',
      removeBullets: true,
      join: 'paragraphs',
      trimEnds: true,
      collapseSpaces: true,
      removeDuplicateLines: true,
      order: 'sort',
      addLineNumbers: true,
    };
    const started = performance.now();
    new TextCleaning().clean(text, everything);
    expect(performance.now() - started).toBeLessThan(5000);
  });
});

describe('TextCleaning, characters', () => {
  it('strips the tags, keeps the line breaks they mean, and writes the entities', () => {
    const html = '<p>Fish &amp; <b>chips</b></p><p>1 &lt; 2<br>done&nbsp;!</p><!-- note -->';
    expect(clean(html, { stripHtml: true })).toBe('Fish & chips\n1 < 2\ndone !\n');
    expect(count(html, { stripHtml: true }, 'strip-html')).toBeGreaterThan(5);
  });

  it('writes the numeric entities, and leaves an unknown or impossible one', () => {
    expect(clean('&#65;&#x42; &unknown; &#0; &#xD800;', { stripHtml: true })).toBe(
      'AB &unknown; &#0; &#xD800;',
    );
  });

  it('copes with an empty text', () => {
    const everything = { join: 'all', blankLines: 'remove', order: 'shuffle' } as const;
    expect(clean('', { ...everything, addLineNumbers: true, removeLineNumbers: true })).toBe('');
  });

  it('drops a script or a style with its content, and leaves a lone < alone', () => {
    expect(clean('a<script>alert(1)</script>b<style>p{}</style>c 2 < 3', { stripHtml: true })).toBe(
      'abc 2 < 3',
    );
  });

  it('removes the emoji whole, with their modifiers, joiners and flags', () => {
    const text = 'Hi 👋🏽 there 👨‍👩‍👧 ❤️ 🇫🇷 ok © 1️⃣';
    expect(clean(text, { removeEmoji: true })).toBe('Hi  there    ok © ');
    expect(count(text, { removeEmoji: true }, 'remove-emoji')).toBe(5);
  });

  it('removes the invisible characters through the unicode engine', () => {
    const text = 'a​b﻿c';
    expect(clean(text, { removeInvisible: true })).toBe('abc');
    expect(count(text, { removeInvisible: true }, 'remove-invisible')).toBe(2);
  });

  it('turns the no-break spaces into plain spaces', () => {
    const text = 'a b c';
    expect(clean(text, { plainSpaces: true })).toBe('a b c');
    expect(count(text, { plainSpaces: true }, 'plain-spaces')).toBe(2);
  });

  it('can keep the no-break spaces of French typography', () => {
    const text = 'Il dit : « oui » ! Vraiment ? 5 000 x y';
    expect(clean(text, { plainSpaces: true, keepFrenchSpaces: true })).toBe(
      'Il dit : « oui » ! Vraiment ? 5 000 x y',
    );
    expect(count(text, { plainSpaces: true, keepFrenchSpaces: true }, 'plain-spaces')).toBe(2);
  });

  it('writes the quotes curly', () => {
    const text = `"Hi," she said. 'Don't go' (and "stay") — it's 5' "x"`;
    expect(clean(text, { quotes: 'curly' })).toBe(
      '“Hi,” she said. ‘Don’t go’ (and “stay”) — it’s 5’ “x”',
    );
    expect(count(text, { quotes: 'curly' }, 'quotes')).toBe(11);
  });

  it('writes the quotes straight', () => {
    expect(clean('“a” ‘b’ „c‟ it’s', { quotes: 'straight' })).toBe('"a" \'b\' "c" it\'s');
  });
});

describe('TextCleaning, lines', () => {
  it('removes line numbers when most of the lines have one', () => {
    const text = '1. one\n2) two\n[3] three\n 04: four\n5 five';
    expect(clean(text, { removeLineNumbers: true })).toBe('one\ntwo\nthree\nfour\nfive');
    expect(count(text, { removeLineNumbers: true }, 'remove-line-numbers')).toBe(5);
  });

  it('keeps a number that starts a line of prose', () => {
    const text = '2024 was a good year.\nIt rained a lot.\nBut we had fun.';
    expect(clean(text, { removeLineNumbers: true })).toBe(text);
  });

  it('removes the bullets and keeps the indentation', () => {
    const text = '• one\n  - two\n* three\n– four\n-five\n1 six';
    expect(clean(text, { removeBullets: true })).toBe('one\n  two\nthree\nfour\n-five\n1 six');
    expect(count(text, { removeBullets: true }, 'remove-bullets')).toBe(4);
  });

  it('removes the duplicate lines, keeping the first and the order', () => {
    const text = 'b\na\nb\n\nc\n\na';
    expect(clean(text, { removeDuplicateLines: true })).toBe('b\na\n\nc\n');
    expect(count(text, { removeDuplicateLines: true }, 'remove-duplicates')).toBe(2);
  });

  it('compares the duplicates by case only when asked', () => {
    expect(clean('A\na', { removeDuplicateLines: true })).toBe('A\na');
    expect(clean('A\na', { removeDuplicateLines: true, ignoreCaseInDuplicates: true })).toBe('A');
  });

  it('sorts the lines, with numbers in their natural order', () => {
    const text = 'item 10\nitem 2\nÉclair\napple';
    expect(clean(text, { order: 'sort', locale: 'fr' })).toBe('apple\nÉclair\nitem 2\nitem 10');
    expect(clean(text, { order: 'sort-descending', locale: 'fr' })).toBe(
      'item 10\nitem 2\nÉclair\napple',
    );
    expect(count(text, { order: 'sort' }, 'order')).toBeGreaterThan(0);
  });

  it('reverses the lines', () => {
    expect(clean('a\nb\nc\n', { order: 'reverse' })).toBe('c\nb\na\n');
  });

  it('shuffles the lines with the random source it is given', () => {
    const lowest = { nextUint32: () => 0 };
    const shuffled = new TextCleaning(lowest).clean('a\nb\nc\nd', {
      ...NO_CLEANING,
      order: 'shuffle',
    });
    expect(shuffled.text).toBe('b\nc\nd\na');
    const real = new TextCleaning().clean('a\nb\nc\nd\ne', { ...NO_CLEANING, order: 'shuffle' });
    expect(real.text.split('\n').sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('numbers the lines, aligned', () => {
    const text = Array.from({ length: 10 }, (_, i) => `l${String(i + 1)}`).join('\n');
    const numbered = clean(text, { addLineNumbers: true }).split('\n');
    expect(numbered[0]).toBe(' 1. l1');
    expect(numbered[9]).toBe('10. l10');
    expect(clean('a\n\nb', { addLineNumbers: true })).toBe('1. a\n2.\n3. b');
  });
});

describe('TextCleaning, line breaks', () => {
  it('rejoins the words hyphenated at the end of a line', () => {
    const text = 'an exam-\nple of a well-\nKnown thing and a long-\n\nbreak';
    expect(clean(text, { rejoinHyphenated: true })).toBe(
      'an example of a well-\nKnown thing and a long-\n\nbreak',
    );
    expect(count(text, { rejoinHyphenated: true }, 'rejoin-hyphenated')).toBe(1);
  });

  it('rejoins the lines broken inside a paragraph, not the paragraphs', () => {
    const text = 'first line\nsecond line\n\nnew paragraph\nends here\n';
    expect(clean(text, { join: 'paragraphs' })).toBe(
      'first line second line\n\nnew paragraph ends here\n',
    );
    expect(count(text, { join: 'paragraphs' }, 'join-lines')).toBe(2);
  });

  it('does not rejoin a list into one line', () => {
    expect(clean('intro\n- one\n- two\n1. three\n2. four', { join: 'paragraphs' })).toBe(
      'intro\n- one\n- two\n1. three\n2. four',
    );
  });

  it('removes every line break, blank lines too', () => {
    expect(clean('a\nb\n\n c \nd\n', { join: 'all' })).toBe('a b c d');
    expect(count('a\nb\n\n c \nd\n', { join: 'all' }, 'join-lines')).toBe(4);
  });
});

describe('TextCleaning, spaces and blank lines', () => {
  it('changes nothing when nothing is asked', () => {
    const outcome = new TextCleaning().clean('a  \n\nb ', NO_CLEANING);
    expect(outcome).toEqual({ text: 'a  \n\nb ', steps: [] });
  });

  it('trims the ends of the lines and counts the lines changed', () => {
    expect(clean('a  \n  b\t\nc', { trimEnds: true })).toBe('a\n  b\nc');
    expect(count('a  \n  b\t\nc', { trimEnds: true }, 'trim-ends')).toBe(2);
  });

  it('trims the starts of the lines', () => {
    expect(clean('  a\n\tb', { trimStarts: true })).toBe('a\nb');
  });

  it('keeps the line ending of the text and its final line break', () => {
    expect(clean('a \r\nb \r\n', { trimEnds: true })).toBe('a\r\nb\r\n');
    expect(clean('a \rb ', { trimEnds: true })).toBe('a\rb');
  });

  it('collapses the runs of spaces but not the indentation', () => {
    const text = '  a   b \t c\n\td  e';
    expect(clean(text, { collapseSpaces: true })).toBe('  a b c\n\td e');
    expect(count(text, { collapseSpaces: true }, 'collapse-spaces')).toBe(3);
  });

  it('removes the blank lines, those with only spaces too', () => {
    const text = 'a\n\n  \nb\n\n';
    expect(clean(text, { blankLines: 'remove' })).toBe('a\nb\n');
    expect(count(text, { blankLines: 'remove' }, 'blank-lines')).toBe(3);
  });

  it('keeps at most one blank line in a row', () => {
    const text = 'a\n\n\n\nb\n\nc';
    expect(clean(text, { blankLines: 'single' })).toBe('a\n\nb\n\nc');
    expect(count(text, { blankLines: 'single' }, 'blank-lines')).toBe(2);
  });
});
