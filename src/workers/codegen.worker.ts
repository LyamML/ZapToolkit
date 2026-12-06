/// <reference lib="webworker" />
import type { CodegenRequest } from './codegenProtocol';
import { CodegenWorkerHost } from './CodegenWorkerHost';
import type { WorkerStarted } from './RequestWorkerClient';

const host = new CodegenWorkerHost();

self.addEventListener('message', (event: MessageEvent<CodegenRequest>) => {
  const request = event.data;
  // The time limit starts now; it includes loading a grammar the first time.
  const started: WorkerStarted = { id: request.id, kind: 'started' };
  self.postMessage(started);
  void host.handle(request).then((response) => {
    self.postMessage(response);
  });
});
