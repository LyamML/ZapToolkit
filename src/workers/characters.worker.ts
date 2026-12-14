/// <reference lib="webworker" />
import type { CharactersRequest } from './charactersProtocol';
import { CharactersWorkerHost, transferablesOf } from './CharactersWorkerHost';
import type { WorkerStarted } from './RequestWorkerClient';

const host = new CharactersWorkerHost();

self.addEventListener('message', (event: MessageEvent<CharactersRequest>) => {
  const request = event.data;
  const started: WorkerStarted = { id: request.id, kind: 'started' };
  self.postMessage(started);
  const response = host.handle(request);
  // The positions of the characters move to the page without a copy.
  self.postMessage(response, transferablesOf(response));
});
