import type { CleanAction, CleanResult } from '../../engines/unicode/TextCleaner';
import type { TextAnalysis } from '../../engines/unicode/TextInspector';
import type { CharactersRequestBody } from '../../workers/charactersProtocol';
import { CharactersWorkerError } from '../../workers/CharactersWorkerClient';
import { CharactersWorkerHost } from '../../workers/CharactersWorkerHost';
import type { CharactersRemote } from './CharactersSession';

/** For tests: the real worker host, in the same thread; every request is recorded. */
export class InProcessRemote implements CharactersRemote {
  readonly requests: CharactersRequestBody[] = [];
  private nextId = 1;
  private readonly host = new CharactersWorkerHost();

  inspect(text: string): Promise<TextAnalysis> {
    this.requests.push({ type: 'inspect', text });
    const response = this.host.handle({ type: 'inspect', text, id: this.nextId++ });
    if (response.ok) return Promise.resolve(response.result as TextAnalysis);
    return Promise.reject(new CharactersWorkerError(response.failure));
  }

  clean(text: string, action: CleanAction): Promise<CleanResult> {
    this.requests.push({ type: 'clean', text, action });
    const response = this.host.handle({ type: 'clean', text, action, id: this.nextId++ });
    if (response.ok) return Promise.resolve(response.result as CleanResult);
    return Promise.reject(new CharactersWorkerError(response.failure));
  }
}
