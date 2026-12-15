import type { TextLanguage } from '../engines/text-stats/Language';
import type { TextAnalysis } from '../engines/text-stats/TextStats';
import type { CommonFailure, WorkerResponse, WorkerStarted } from './RequestWorkerClient';

/** Messages between the text analysis tool and its Web Worker. */

export interface TextStatsRequestBody {
  readonly type: 'analyse';
  readonly text: string;
  readonly language: TextLanguage;
}

export type TextStatsRequestType = TextStatsRequestBody['type'];

export type TextStatsRequest = TextStatsRequestBody & { readonly id: number };

export interface TextStatsResults {
  readonly analyse: TextAnalysis;
}

/** Why a request gave no result: never the text, never a stack. */
export type TextStatsFailure =
  /** The browser cannot start a Web Worker. */
  { readonly code: 'no-worker' } | CommonFailure<TextStatsRequestType>;

export type TextStatsResponse = WorkerResponse<TextAnalysis, TextStatsFailure>;

export type TextStatsWorkerMessage = WorkerStarted | TextStatsResponse;
