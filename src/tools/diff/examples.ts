import type { DiffMode } from './DiffSession';

/** Two versions of a small text for each mode, to see the tool at work. */
export const EXAMPLES: Readonly<Record<DiffMode, { readonly old: string; readonly new: string }>> =
  {
    text: {
      old: [
        'function greet(name) {',
        '  const message = "Hello, " + name;',
        '  console.log(message);',
        '  return message;',
        '}',
        '',
        'greet("Ada");',
        '',
      ].join('\n'),
      new: [
        'function greet(name, mark = "!") {',
        '  const message = `Hello, ${name}${mark}`;',
        '  console.log(message);',
        '  return message;',
        '}',
        '',
        'greet("Ada");',
        'greet("Grace", "?");',
        '',
      ].join('\n'),
    },
    json: {
      old: `${JSON.stringify(
        {
          name: 'zap',
          version: '1.2.0',
          private: true,
          scripts: { dev: 'vite', build: 'vite build' },
          keywords: ['tools', 'pdf'],
        },
        null,
        2,
      )}\n`,
      new: `${JSON.stringify(
        {
          version: '1.3.0',
          name: 'zap',
          scripts: { dev: 'vite', build: 'tsc -b && vite build', test: 'vitest' },
          keywords: ['tools', 'pdf', 'json'],
        },
        null,
        2,
      )}\n`,
    },
  };
