import type { DiffOutcome, DiffRequestBody } from '../../workers/diffProtocol';
import { DiffWorkerError } from '../../workers/DiffWorkerClient';
import { DiffWorkerHost } from '../../workers/DiffWorkerHost';
import type { DiffRequester } from './DiffSession';

/** For tests: the real worker host, in the same thread; every request is recorded. */
export class InProcessDiff implements DiffRequester {
  readonly requests: DiffRequestBody[] = [];
  private nextId = 1;
  private readonly host = new DiffWorkerHost();

  request(body: DiffRequestBody): Promise<DiffOutcome> {
    this.requests.push(body);
    const id = this.nextId;
    this.nextId += 1;
    const response = this.host.handle({ ...body, id });
    return response.ok
      ? Promise.resolve(response.result)
      : Promise.reject(new DiffWorkerError(response.failure));
  }
}
