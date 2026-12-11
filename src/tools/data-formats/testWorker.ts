import { DataWorkerError } from '../../workers/DataWorkerClient';
import { DataWorkerHost } from '../../workers/DataWorkerHost';
import type { DataRequestBody, DataResults } from '../../workers/dataProtocol';
import type { DataRequester } from './DataFormatsSession';

/** For tests: the real worker host, in the same thread; every request is recorded. */
export class InProcessData implements DataRequester {
  readonly requests: DataRequestBody[] = [];
  private nextId = 1;
  private readonly host = new DataWorkerHost();

  request<T extends DataRequestBody['type']>(
    body: DataRequestBody & { readonly type: T },
  ): Promise<DataResults[T]> {
    this.requests.push(body);
    const id = this.nextId;
    this.nextId += 1;
    return this.host.handle({ ...body, id }).then((response) => {
      if (response.ok) return response.result as DataResults[T];
      throw new DataWorkerError(response.failure);
    });
  }
}
