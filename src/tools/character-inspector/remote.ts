import type { CharactersWorkerClient } from '../../workers/CharactersWorkerClient';
import type { CharactersRemote } from './CharactersSession';

/** The session's view of the worker: two questions, whatever the protocol is. */
export function remoteOf(client: CharactersWorkerClient): CharactersRemote {
  return {
    inspect: (text) => client.request({ type: 'inspect', text }),
    clean: (text, action) => client.request({ type: 'clean', text, action }),
  };
}
