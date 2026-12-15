import type { RunRequest, RunResult } from '../engines/regex/RegexRunner';
import type { WorkerResponse, WorkerStarted } from './RequestWorkerClient';

/** Messages between the regex tester and its Web Worker. */

export type RegexRunBody = Omit<RunRequest, 'limit'>;

export type RegexWorkerRequest = RegexRunBody & { readonly id: number };

/** Why a run gave no result: never the text, never a stack. */
export type RegexFailure =
  /** Past the time limit: the pattern backtracks without end; the worker was stopped. */
  | { readonly code: 'timeout'; readonly limitMs: number }
  /** The replaced text is longer than a string can be. */
  | { readonly code: 'too-large' }
  /** The browser cannot start a Web Worker, or the worker crashed. */
  | { readonly code: 'worker-failed' }
  /** A newer run took its place. */
  | { readonly code: 'superseded' };

export type RegexWorkerResponse = WorkerResponse<
  RunResult,
  Extract<RegexFailure, { readonly code: 'too-large' | 'worker-failed' }>
>;

export type RegexWorkerMessage = WorkerStarted | RegexWorkerResponse;
