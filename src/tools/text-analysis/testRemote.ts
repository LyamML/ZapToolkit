import type { TextLanguage } from '../../engines/text-stats/Language';
import type { TextAnalysis } from '../../engines/text-stats/TextStats';
import { TextStatsWorkerError } from '../../workers/TextStatsWorkerClient';
import { TextStatsWorkerHost } from '../../workers/TextStatsWorkerHost';
import type { TextAnalysisRemote } from './TextAnalysisSession';

/** For tests: the real worker host, in the same thread; every request is recorded. */
export class InProcessRemote implements TextAnalysisRemote {
  readonly requests: { text: string; language: TextLanguage }[] = [];
  private nextId = 1;
  private readonly host = new TextStatsWorkerHost();

  analyse(text: string, language: TextLanguage): Promise<TextAnalysis> {
    this.requests.push({ text, language });
    const response = this.host.handle({ type: 'analyse', text, language, id: this.nextId++ });
    if (response.ok) return Promise.resolve(response.result);
    return Promise.reject(new TextStatsWorkerError(response.failure));
  }
}
