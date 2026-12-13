import type {
  OpenProgress,
  ReadSettings,
  SaveRequest,
  TableSource,
  TableSummary,
  TableWindow,
} from '../engines/csv/CsvWorkshop';
import type {
  CsvWorkshopErrorCode,
  CsvWorkshopErrorDetails,
} from '../engines/csv/CsvWorkshopError';
import type { ViewQuery } from '../engines/csv/query/TableQuery';
import type { WrittenBytes, WrittenText } from '../engines/csv/write/TableWriters';
import type { CommonFailure, WorkerProgress, WorkerResponse } from './RequestWorkerClient';

/**
 * Messages between the CSV workshop and its Web Worker (spec § 7). The worker keeps the
 * table: the page sends what it wants to see and gets the rows in view, never the table.
 */
export type CsvRequestBody =
  | { readonly type: 'open'; readonly source: TableSource; readonly settings: ReadSettings }
  | { readonly type: 'reread'; readonly settings: ReadSettings }
  | { readonly type: 'view'; readonly query: ViewQuery }
  | {
      readonly type: 'window';
      readonly from: number;
      readonly count: number;
      readonly columnFrom: number;
      readonly columnTo: number;
    }
  | { readonly type: 'cell'; readonly row: number; readonly column: number }
  | { readonly type: 'locate'; readonly row: number }
  | { readonly type: 'guarded'; readonly viewOnly: boolean }
  /** The text of a save: copy, handoffs. */
  | { readonly type: 'save'; readonly request: SaveRequest }
  /** A file to download: its bytes are moved to the page, not copied. */
  | { readonly type: 'save-file'; readonly request: SaveRequest }
  /** « Annuler » an opening: the table it replaced comes back. */
  | { readonly type: 'restore' }
  | { readonly type: 'close' };

export type CsvRequestType = CsvRequestBody['type'];

export type CsvRequest = CsvRequestBody & { readonly id: number };

export interface CsvResults {
  readonly open: TableSummary;
  readonly reread: TableSummary;
  readonly view: { readonly version: number; readonly count: number };
  readonly window: TableWindow;
  readonly cell: string;
  readonly locate: number;
  readonly guarded: number;
  readonly save: WrittenText;
  readonly 'save-file': WrittenBytes;
  readonly restore: boolean;
  readonly close: null;
}

/** Why a request failed: a code and what its sentence needs, never a cell nor a stack. */
export type CsvFailure =
  | { readonly code: CsvWorkshopErrorCode; readonly details: CsvWorkshopErrorDetails }
  /** The browser cannot start a Web Worker (E11). */
  | { readonly code: 'no-worker' }
  | CommonFailure<CsvRequestType>;

export type CsvResponse = WorkerResponse<CsvResults[CsvRequestType], CsvFailure>;

export type CsvWorkerMessage = (WorkerProgress & { readonly progress: OpenProgress }) | CsvResponse;
