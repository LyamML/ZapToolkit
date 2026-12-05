/// <reference lib="webworker" />
import type { JsonQueryEngine } from '../engines/json/JsonQueryEngine';
import type { SchemaValidator } from '../engines/json/SchemaValidator';
import type { JsonRequest, JsonStarted } from './jsonProtocol';
import { JsonWorkerHost } from './JsonWorkerHost';

let queryEngine: Promise<JsonQueryEngine> | undefined;
let schemaValidator: Promise<SchemaValidator> | undefined;

/** json-p3 and @cfworker/json-schema are only downloaded by the tabs that need them. */
const host = new JsonWorkerHost({
  queryEngine: () =>
    (queryEngine ??= import('../engines/json/JsonP3QueryEngine').then(
      ({ JsonP3QueryEngine }) => new JsonP3QueryEngine(),
    )),
  schemaValidator: () =>
    (schemaValidator ??= import('../engines/json/CfworkerSchemaValidator').then(
      ({ CfworkerSchemaValidator }) => new CfworkerSchemaValidator(),
    )),
});

self.addEventListener('message', (event: MessageEvent<JsonRequest>) => {
  const started: JsonStarted = { id: event.data.id, kind: 'started' };
  self.postMessage(started);
  void host.handle(event.data).then((response) => {
    self.postMessage(response);
  });
});
