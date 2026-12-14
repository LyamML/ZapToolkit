/// <reference lib="webworker" />
import type { DiffRequest } from './diffProtocol';
import { DiffWorkerHost } from './DiffWorkerHost';
import type { WorkerStarted } from './RequestWorkerClient';

const host = new DiffWorkerHost();

self.addEventListener('message', (event: MessageEvent<DiffRequest>) => {
  const request = event.data;
  // The time limit starts now.
  const started: WorkerStarted = { id: request.id, kind: 'started' };
  self.postMessage(started);
  self.postMessage(host.handle(request));
});
