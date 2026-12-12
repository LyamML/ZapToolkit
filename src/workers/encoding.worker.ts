/// <reference lib="webworker" />
import type { EncodingRequest } from './encodingProtocol';
import { EncodingWorkerHost, transferablesOf } from './EncodingWorkerHost';
import type { WorkerStarted } from './RequestWorkerClient';

const host = new EncodingWorkerHost();

self.addEventListener('message', (event: MessageEvent<EncodingRequest>) => {
  const request = event.data;
  // The time limit starts once the HTML entities are loaded, the first time they are needed.
  const started: WorkerStarted = { id: request.id, kind: 'started' };
  void host
    .handle(request, () => {
      self.postMessage(started);
    })
    .then((response) => {
      // A decoded file moves to the page without a copy: the worker does not keep it.
      self.postMessage(response, transferablesOf(response));
    });
});
