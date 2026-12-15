import { describe, expect, it, vi } from 'vitest';

import { NO_CLEANING } from '../engines/text-clean/CleanOptions';
import { TextCleaning } from '../engines/text-clean/TextCleaning';
import { TextCleanWorkerHost } from './TextCleanWorkerHost';

describe('TextCleanWorkerHost', () => {
  it('cleans a text and compares it with the original', () => {
    const response = new TextCleanWorkerHost().handle({
      type: 'clean',
      text: 'a  \nb',
      options: { ...NO_CLEANING, trimEnds: true },
      id: 1,
    });
    expect(response).toMatchObject({
      id: 1,
      ok: true,
      result: {
        text: 'a\nb',
        steps: [{ step: 'trim-ends', count: 1 }],
        preview: { identical: false },
      },
    });
  });

  it('never sends a stack trace or the text back', () => {
    const cleaning = new TextCleaning();
    vi.spyOn(cleaning, 'clean').mockImplementation(() => {
      throw new Error('secret text');
    });
    expect(
      new TextCleanWorkerHost(cleaning).handle({
        type: 'clean',
        text: 's',
        options: NO_CLEANING,
        id: 3,
      }),
    ).toEqual({ id: 3, ok: false, failure: { code: 'worker-failed' } });
  });
});
