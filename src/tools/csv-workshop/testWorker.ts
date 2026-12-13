import type { OpenProgress } from '../../engines/csv/CsvWorkshop';
import { CsvWorkerError } from '../../workers/CsvWorkshopWorkerClient';
import { CsvWorkshopWorkerHost } from '../../workers/CsvWorkshopWorkerHost';
import type { CsvRequestBody, CsvRequestType, CsvResults } from '../../workers/csvWorkshopProtocol';
import type { CsvRequester } from './CsvWorkshopSession';

/** For tests: the real worker host, in the same thread; every request is recorded. */
export class InProcessCsv implements CsvRequester {
  readonly requests: CsvRequestBody[] = [];
  disposed = 0;
  private nextId = 1;
  private host = new CsvWorkshopWorkerHost();
  private listener: ((progress: OpenProgress) => void) | undefined;

  request<T extends CsvRequestType>(
    body: CsvRequestBody & { readonly type: T },
  ): Promise<CsvResults[T]> {
    this.requests.push(body);
    const id = this.nextId;
    this.nextId += 1;
    return Promise.resolve().then(() => {
      const response = this.host.handle({ ...body, id }, (progress) => this.listener?.(progress));
      if (response.ok) return response.result as CsvResults[T];
      throw new CsvWorkerError(response.failure);
    });
  }

  dispose(): void {
    this.disposed += 1;
    this.host = new CsvWorkshopWorkerHost();
  }

  onProgress(listener: ((progress: OpenProgress) => void) | undefined): void {
    this.listener = listener;
  }
}
