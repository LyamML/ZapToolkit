import { CfworkerSchemaValidator } from '../../engines/json/CfworkerSchemaValidator';
import { JsonP3QueryEngine } from '../../engines/json/JsonP3QueryEngine';
import type { JsonRequestBody, JsonRequestType, JsonResults } from '../../workers/jsonProtocol';
import { JsonWorkerError } from '../../workers/JsonWorkerClient';
import { JsonWorkerHost } from '../../workers/JsonWorkerHost';
import type { JsonRequester } from './JsonWorkshopSession';

/** For tests: the real worker host, in the same thread; every request is recorded. */
export class InProcessWorker implements JsonRequester {
  readonly requests: JsonRequestBody[] = [];
  private nextId = 1;
  private readonly host = new JsonWorkerHost(
    {
      queryEngine: () => Promise.resolve(new JsonP3QueryEngine()),
      schemaValidator: () => Promise.resolve(new CfworkerSchemaValidator()),
    },
    () => new Date('2026-12-05T10:00:00Z'),
  );

  async request<T extends JsonRequestType>(
    body: JsonRequestBody & { readonly type: T },
  ): Promise<JsonResults[T]> {
    this.requests.push(body);
    const id = this.nextId;
    this.nextId += 1;
    const response = await this.host.handle({ ...body, id });
    if (!response.ok) {
      throw new JsonWorkerError(response.failure);
    }
    return response.result as JsonResults[T];
  }

  count(type: JsonRequestType): number {
    return this.requests.filter((request) => request.type === type).length;
  }
}
