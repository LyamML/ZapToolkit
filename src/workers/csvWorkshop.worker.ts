/// <reference lib="webworker" />
import type { CsvRequest } from './csvWorkshopProtocol';
import { CsvWorkshopWorkerHost, transferOf } from './CsvWorkshopWorkerHost';

const host = new CsvWorkshopWorkerHost();

self.addEventListener('message', (event: MessageEvent<CsvRequest>) => {
  const request = event.data;
  const response = host.handle(request, (progress) => {
    self.postMessage({ id: request.id, kind: 'progress', progress });
  });
  self.postMessage(response, transferOf(response));
});
