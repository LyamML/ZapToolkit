/// <reference lib="webworker" />
import type { RegexWorkerRequest } from './regexProtocol';
import { RegexWorkerHost } from './RegexWorkerHost';
import type { WorkerStarted } from './RequestWorkerClient';

const host = new RegexWorkerHost();

self.addEventListener('message', (event: MessageEvent<RegexWorkerRequest>) => {
  const request = event.data;
  // The time limit starts now, not while the worker was loading.
  const started: WorkerStarted = { id: request.id, kind: 'started' };
  self.postMessage(started);
  self.postMessage(host.handle(request));
});
