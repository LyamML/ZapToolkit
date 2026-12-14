import { runRegex } from '../engines/regex/RegexRunner';
import type { RegexWorkerRequest, RegexWorkerResponse } from './regexProtocol';

/**
 * Runs inside the regex tester's Web Worker: a pattern that backtracks without end blocks
 * the worker, never the page, which stops the worker past its time limit. Only results and
 * failure codes cross back, never a stack trace nor the text.
 */
export class RegexWorkerHost {
  constructor(private readonly run = runRegex) {}

  handle(request: RegexWorkerRequest): RegexWorkerResponse {
    const { id, ...body } = request;
    try {
      return { id, ok: true, result: this.run(body) };
    } catch (error) {
      // A replacement like `$&$&$&` on a long text can give more than a string can hold.
      const code = error instanceof RangeError ? 'too-large' : 'worker-failed';
      return { id, ok: false, failure: { code } };
    }
  }
}
