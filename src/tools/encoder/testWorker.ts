import type { CodecResult } from '../../engines/encoding/EncodingTypes';
import type { EncodingRequestBody } from '../../workers/encodingProtocol';
import { EncodingWorkerError } from '../../workers/EncodingWorkerClient';
import { EncodingWorkerHost } from '../../workers/EncodingWorkerHost';
import type { EncodingRequester } from './EncoderSession';

/** For tests: the real worker host, in the same thread; every request is recorded. */
export class InProcessEncoding implements EncodingRequester {
  readonly requests: EncodingRequestBody[] = [];
  private nextId = 1;
  private readonly host = new EncodingWorkerHost();

  request(body: EncodingRequestBody): Promise<CodecResult> {
    this.requests.push(body);
    const id = this.nextId;
    this.nextId += 1;
    return this.host.handle({ ...body, id }).then((response) => {
      if (response.ok) return response.result;
      throw new EncodingWorkerError(response.failure);
    });
  }
}
