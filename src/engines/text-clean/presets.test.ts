import { describe, expect, it } from 'vitest';

import { NO_CLEANING } from './CleanOptions';
import { PRESET_IDS, presetOptions } from './presets';
import { TextCleaning } from './TextCleaning';

describe('presets', () => {
  it('each starts from a cleaning that does something', () => {
    for (const preset of PRESET_IDS) {
      expect(presetOptions(preset)).not.toEqual(NO_CLEANING);
    }
  });

  it('cleans a text copied from a PDF', () => {
    const copied =
      'The  quick brown fox jumps over the lazy\ndog and runs back to its ker-\nnel at night. \n\nNext para-\ngraph.\n';
    const { text } = new TextCleaning().clean(copied, presetOptions('pdf-text'));
    expect(text).toBe(
      'The quick brown fox jumps over the lazy dog and runs back to its kernel at night.\n\nNext paragraph.\n',
    );
  });

  it('removes the line breaks, leaving one line', () => {
    const { text } = new TextCleaning().clean('a\nb  c\n', presetOptions('remove-line-breaks'));
    expect(text).toBe('a b c');
  });
});
