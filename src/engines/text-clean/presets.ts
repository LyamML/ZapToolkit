import { NO_CLEANING, type CleanOptions } from './CleanOptions';

/** The starting points of the tool, one for each way in. */
export const PRESET_IDS = [
  'tidy',
  'pdf-text',
  'remove-line-breaks',
  'remove-duplicate-lines',
  'sort-lines',
  'reverse-lines',
  'shuffle-lines',
  'remove-empty-lines',
  'trim-whitespace',
  'remove-extra-spaces',
  'line-numbers',
  'strip-html-tags',
  'smart-quotes',
] as const;
export type PresetId = (typeof PRESET_IDS)[number];

const changes: Record<PresetId, Partial<CleanOptions>> = {
  tidy: { removeInvisible: true, trimEnds: true, collapseSpaces: true, blankLines: 'single' },
  'pdf-text': {
    removeInvisible: true,
    plainSpaces: true,
    rejoinHyphenated: true,
    join: 'paragraphs',
    trimStarts: true,
    trimEnds: true,
    collapseSpaces: true,
  },
  'remove-line-breaks': { join: 'all', collapseSpaces: true },
  'remove-duplicate-lines': { removeDuplicateLines: true },
  'sort-lines': { order: 'sort' },
  'reverse-lines': { order: 'reverse' },
  'shuffle-lines': { order: 'shuffle' },
  'remove-empty-lines': { blankLines: 'remove' },
  'trim-whitespace': { trimStarts: true, trimEnds: true },
  'remove-extra-spaces': { collapseSpaces: true, trimEnds: true },
  'line-numbers': { addLineNumbers: true },
  'strip-html-tags': { stripHtml: true },
  'smart-quotes': { quotes: 'curly' },
};

/** The options a preset starts with: nothing is done but what its name says. */
export function presetOptions(preset: PresetId): CleanOptions {
  return { ...NO_CLEANING, ...changes[preset] };
}
