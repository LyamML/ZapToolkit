/// <reference lib="webworker" />
import type { DataRequest } from './dataProtocol';
import { DataWorkerHost } from './DataWorkerHost';
import type { WorkerStarted } from './RequestWorkerClient';

const host = new DataWorkerHost();

self.addEventListener('message', (event: MessageEvent<DataRequest>) => {
  const request = event.data;
  // The time limit starts once the reader is loaded, the first time a format is read.
  const started: WorkerStarted = { id: request.id, kind: 'started' };
  void host
    .handle(request, () => {
      self.postMessage(started);
    })
    .then((response) => {
      self.postMessage(response);
    });
});
