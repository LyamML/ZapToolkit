import type { TextStatsWorkerClient } from '../../workers/TextStatsWorkerClient';
import type { TextAnalysisRemote } from './TextAnalysisSession';

/** The session's view of the worker: one question, whatever the protocol is. */
export function remoteOf(client: TextStatsWorkerClient): TextAnalysisRemote {
  return {
    analyse: (text, language) => client.request({ type: 'analyse', text, language }),
  };
}
