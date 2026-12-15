/// <reference lib="webworker" />
import type { WorkerStarted } from './RequestWorkerClient';
import type { TextCleanRequest } from './textCleanProtocol';
import { TextCleanWorkerHost } from './TextCleanWorkerHost';

const host = new TextCleanWorkerHost();

self.addEventListener('message', (event: MessageEvent<TextCleanRequest>) => {
  const request = event.data;
  const started: WorkerStarted = { id: request.id, kind: 'started' };
  self.postMessage(started);
  self.postMessage(host.handle(request));
});
