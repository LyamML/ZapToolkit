import { afterEach, describe, expect, it, vi } from 'vitest';

import { TextStats } from '../engines/text-stats/TextStats';
import type {
  TextStatsFailure,
  TextStatsRequest,
  TextStatsWorkerMessage,
} from './textStatsProtocol';
import {
  TEXT_STATS_TIME_LIMITS,
  TextStatsWorkerClient,
  TextStatsWorkerError,
  type TextStatsWorkerPort,
} from './TextStatsWorkerClient';
import { TextStatsWorkerHost } from './TextStatsWorkerHost';

describe('TextStatsWorkerHost', () => {
  it('analyses a text', () => {
    const response = new TextStatsWorkerHost().handle({
      type: 'analyse',
      text: 'one two',
      language: 'en',
      id: 1,
    });
    expect(response).toMatchObject({ id: 1, ok: true, result: { counts: { words: 2 } } });
  });

  it('never sends a stack trace or the text back', () => {
    const analyse = vi.spyOn(TextStats.prototype, 'analyse').mockImplementation(() => {
      throw new Error('secret text');
    });
    expect(
      new TextStatsWorkerHost().handle({ type: 'analyse', text: 's', language: 'en', id: 3 }),
    ).toEqual({ id: 3, ok: false, failure: { code: 'worker-failed' } });
    analyse.mockRestore();
  });
});

/** Stands in for a real Worker: same message flow, same thread. */
class InProcessPort implements TextStatsWorkerPort {
  terminated = false;
  silent = false;
  private message: ((event: MessageEvent<TextStatsWorkerMessage>) => void) | undefined;

  constructor(private readonly host: TextStatsWorkerHost) {}

  postMessage(request: TextStatsRequest): void {
    this.send({ id: request.id, kind: 'started' });
    if (!this.silent) this.send(this.host.handle(request));
  }

  addEventListener(
    type: 'message' | 'error',
    listener: (event: MessageEvent<TextStatsWorkerMessage>) => void,
  ): void {
    if (type === 'message') this.message = listener;
  }

  terminate(): void {
    this.terminated = true;
  }

  private send(message: TextStatsWorkerMessage): void {
    if (!this.terminated) {
      this.message?.({ data: message } as MessageEvent<TextStatsWorkerMessage>);
    }
  }
}

async function failureOf(promise: Promise<unknown>): Promise<TextStatsFailure> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof TextStatsWorkerError) return error.failure;
    throw error;
  }
  throw new Error('Expected a failure');
}

const analyse = (text: string) => ({ type: 'analyse' as const, text, language: 'en' as const });

describe('TextStatsWorkerClient', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives the result of a request', async () => {
    const client = new TextStatsWorkerClient(() => new InProcessPort(new TextStatsWorkerHost()));
    expect((await client.request(analyse('a b c'))).counts.words).toBe(3);
  });

  it('drops the older request when a newer one comes: the latest wins', async () => {
    const port = new InProcessPort(new TextStatsWorkerHost());
    port.silent = true;
    const client = new TextStatsWorkerClient(() => port);
    const first = failureOf(client.request(analyse('a')));
    const second = failureOf(client.request(analyse('b')));
    expect(await first).toEqual({ code: 'superseded' });
    client.dispose();
    expect(await second).toEqual({ code: 'worker-failed' });
  });

  it('stops a worker that takes too long, and says so', async () => {
    vi.useFakeTimers();
    const port = new InProcessPort(new TextStatsWorkerHost());
    port.silent = true;
    const client = new TextStatsWorkerClient(() => port);
    const failure = failureOf(client.request(analyse('a')));
    await vi.advanceTimersByTimeAsync(TEXT_STATS_TIME_LIMITS.analyse + 1);
    expect(await failure).toEqual({ code: 'timeout', kind: 'analyse' });
    expect(port.terminated).toBe(true);
  });
});
