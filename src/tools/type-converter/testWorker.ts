import type { CodegenRequestBody, CodegenResults } from '../../workers/codegenProtocol';
import { CodegenWorkerError } from '../../workers/CodegenWorkerClient';
import { CodegenWorkerHost } from '../../workers/CodegenWorkerHost';
import type { CodegenRequester } from './TypeConverterSession';

/** For tests: the real worker host, in the same thread; every request is recorded. */
export class InProcessCodegen implements CodegenRequester {
  readonly requests: CodegenRequestBody[] = [];
  private nextId = 1;
  private readonly host = new CodegenWorkerHost();

  request(
    body: CodegenRequestBody & { readonly type: 'convert' },
  ): Promise<CodegenResults['convert']> {
    this.requests.push(body);
    const id = this.nextId;
    this.nextId += 1;
    return this.host.handle({ ...body, id }).then((response) => {
      if (response.ok) return response.result;
      throw new CodegenWorkerError(response.failure);
    });
  }
}
