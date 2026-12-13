import { EncodingEngine } from '../engines/encoding/EncodingEngine';
import type { EncodingRequest, EncodingResponse } from './encodingProtocol';

/**
 * Runs inside the encoder's Web Worker: a long text never freezes the page, which stops the
 * worker past its time limit (E9). Only results and failure codes cross back, never a stack
 * trace nor the text of the input.
 */
export class EncodingWorkerHost {
  constructor(private readonly engine = new EncodingEngine()) {}

  /**
   * Loads the table of HTML entities first when the request decodes them. `started` is called
   * before: the time limit covers the load too, so a table that never comes ends in E9.
   */
  async handle(
    request: EncodingRequest,
    started: () => void = () => undefined,
  ): Promise<EncodingResponse> {
    try {
      started();
      await this.engine.prepare(request);
      return { id: request.id, ok: true, result: this.engine.run(request) };
    } catch {
      return { id: request.id, ok: false, failure: { code: 'worker-failed' } };
    }
  }
}

/** The buffers of a response that can move to the page without a copy (a decoded file). */
export function transferablesOf(response: EncodingResponse): ArrayBuffer[] {
  if (!response.ok) return [];
  const { result } = response;
  if (result.kind !== 'file' && result.kind !== 'not-utf8') return [];
  const { buffer } = result.bytes;
  return buffer instanceof ArrayBuffer ? [buffer] : [];
}
