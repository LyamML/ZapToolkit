/// <reference lib="webworker" />
import type { CodegenRequest } from './codegenProtocol';
import { CodegenWorkerHost } from './CodegenWorkerHost';
import type { WorkerStarted } from './RequestWorkerClient';

const host = new CodegenWorkerHost();

self.addEventListener('message', (event: MessageEvent<CodegenRequest>) => {
  const request = event.data;
  // The time limit starts once the grammar is loaded, the first time a language is read.
  const started: WorkerStarted = { id: request.id, kind: 'started' };
  void host
    .handle(request, () => {
      self.postMessage(started);
    })
    .then((response) => {
      self.postMessage(response);
    });
});
