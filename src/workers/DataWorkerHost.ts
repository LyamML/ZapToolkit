import { DataConverter } from '../engines/data/DataConverter';
import { DataError } from '../engines/data/DataError';
import { decodeBytes } from '../engines/data/text/TextDecoding';
import type { DataFailure, DataRequest, DataResponse } from './dataProtocol';

/**
 * Runs inside the data formats tool's Web Worker: a large or crafted source never freezes
 * the page, which stops the worker past its time limit (E10). Only results and failure
 * codes cross back, never a stack trace.
 */
export class DataWorkerHost {
  constructor(private readonly converter = new DataConverter()) {}

  /**
   * Loads the reader of the source first (YAML, XML and TOML are separate files); `started`
   * is called once it is loaded, so the time limit is for the conversion only.
   */
  async handle(request: DataRequest, started: () => void = () => undefined): Promise<DataResponse> {
    try {
      if (request.type === 'decode') {
        started();
        return { id: request.id, ok: true, result: decodeBytes(request.bytes, request.encoding) };
      }
      await this.converter.prepare(request);
      started();
      return { id: request.id, ok: true, result: this.converter.convert(request) };
    } catch (error) {
      return { id: request.id, ok: false, failure: failureOf(error) };
    }
  }
}

function failureOf(error: unknown): DataFailure {
  if (error instanceof DataError) {
    return { code: error.code, details: error.details };
  }
  return { code: 'worker-failed' };
}
