import type { CleanOptions } from '../../engines/text-clean/CleanOptions';
import type { CleanReport } from '../../workers/textCleanProtocol';
import { TextCleanWorkerError } from '../../workers/TextCleanWorkerClient';
import { TextCleanWorkerHost } from '../../workers/TextCleanWorkerHost';
import type { TextCleanRemote } from './CleanerSession';

/** For tests: the real worker host, in the same thread; every request is recorded. */
export class InProcessRemote implements TextCleanRemote {
  readonly requests: { text: string; options: CleanOptions }[] = [];
  private nextId = 1;
  private readonly host = new TextCleanWorkerHost();

  clean(text: string, options: CleanOptions): Promise<CleanReport> {
    this.requests.push({ text, options });
    const response = this.host.handle({ type: 'clean', text, options, id: this.nextId++ });
    if (response.ok) return Promise.resolve(response.result);
    return Promise.reject(new TextCleanWorkerError(response.failure));
  }
}
