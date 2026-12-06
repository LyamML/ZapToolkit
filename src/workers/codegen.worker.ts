/// <reference lib="webworker" />
import type { CodegenRequest } from './codegenProtocol';
import { CodegenWorkerHost } from './CodegenWorkerHost';
import type { WorkerStarted } from './RequestWorkerClient';

const host = new CodegenWorkerHost();

self.addEventListener('message', (event: MessageEvent<CodegenRequest>) => {
  const request = event.data;
  // Everything the converter needs is in this file: the time limit starts now.
  const started: WorkerStarted = { id: request.id, kind: 'started' };
  self.postMessage(started);
  self.postMessage(host.handle(request));
});
