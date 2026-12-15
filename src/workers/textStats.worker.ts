/// <reference lib="webworker" />
import type { WorkerStarted } from './RequestWorkerClient';
import type { TextStatsRequest } from './textStatsProtocol';
import { TextStatsWorkerHost } from './TextStatsWorkerHost';

const host = new TextStatsWorkerHost();

self.addEventListener('message', (event: MessageEvent<TextStatsRequest>) => {
  const request = event.data;
  const started: WorkerStarted = { id: request.id, kind: 'started' };
  self.postMessage(started);
  self.postMessage(host.handle(request));
});
