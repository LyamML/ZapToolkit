import type { TextCleanWorkerClient } from '../../workers/TextCleanWorkerClient';
import type { TextCleanRemote } from './CleanerSession';

/** The session's view of the worker: one question, whatever the protocol is. */
export function remoteOf(client: TextCleanWorkerClient): TextCleanRemote {
  return {
    clean: (text, options) => client.request({ type: 'clean', text, options }),
  };
}
