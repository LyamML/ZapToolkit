import { afterEach, describe, expect, it, vi } from 'vitest';

import type { RegexFailure, RegexWorkerMessage, RegexWorkerRequest } from './regexProtocol';
import { RegexWorkerClient, RegexWorkerError, type RegexWorkerPort } from './RegexWorkerClient';
import { RegexWorkerHost } from './RegexWorkerHost';

const BODY = { source: '\\d+', flags: 'g', text: 'a1 b22', replacement: '#' };

describe('RegexWorkerHost', () => {
  it('answers with the run of the pattern', () => {
    expect(new RegexWorkerHost().handle({ ...BODY, id: 7 })).toMatchObject({
      id: 7,
      ok: true,
      result: { ok: true, run: { replaced: 'a# b#', parts: ['a', ' b', ''] } },
    });
  });

  it('says a replaced text too long for a string is too large, never more', () => {
    const tooLong = new RegexWorkerHost(() => {
      throw new RangeError('Invalid string length');
    });
    expect(tooLong.handle({ ...BODY, id: 1 })).toEqual({
      id: 1,
      ok: false,
      failure: { code: 'too-large' },
    });
    const broken = new RegexWorkerHost(() => {
      throw new Error('secret text');
    });
    expect(broken.handle({ ...BODY, id: 2 })).toEqual({
      id: 2,
      ok: false,
      failure: { code: 'worker-failed' },
    });
  });
});

/** Stands in for a real Worker: same messages, same thread; a `stuck` one never answers. */
class FakePort implements RegexWorkerPort {
  terminated = false;
  #message: ((event: MessageEvent<RegexWorkerMessage>) => void) | undefined;
  #error: (() => void) | undefined;

  constructor(private readonly stuck: boolean) {}

  postMessage(request: RegexWorkerRequest): void {
    this.send({ id: request.id, kind: 'started' });
    if (!this.stuck) {
      const response = new RegexWorkerHost().handle(request);
      queueMicrotask(() => {
        this.send(response);
      });
    }
  }

  addEventListener(
    type: 'message' | 'error',
    listener: (event: MessageEvent<RegexWorkerMessage>) => void,
  ): void {
    if (type === 'message') this.#message = listener;
    else this.#error = listener as () => void;
  }

  terminate(): void {
    this.terminated = true;
  }

  crash(): void {
    this.#error?.();
  }

  private send(message: RegexWorkerMessage): void {
    if (!this.terminated) {
      this.#message?.({ data: message } as MessageEvent<RegexWorkerMessage>);
    }
  }
}

function client({ limitMs = 1000, stuck = false } = {}) {
  const ports: FakePort[] = [];
  const setup = { stuck };
  const regex = new RegexWorkerClient(() => {
    const port = new FakePort(setup.stuck);
    ports.push(port);
    return port;
  }, limitMs);
  return { regex, ports, setup };
}

async function failureOf(promise: Promise<unknown>): Promise<RegexFailure> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof RegexWorkerError) return error.failure;
    throw error;
  }
  throw new Error('The run did not fail');
}

describe('RegexWorkerClient', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives the result of the worker, started once for every run', async () => {
    const { regex, ports } = client();
    expect(await regex.run(BODY)).toMatchObject({ ok: true, run: { replaced: 'a# b#' } });
    expect(await regex.run({ ...BODY, text: '333' })).toMatchObject({
      ok: true,
      run: { replaced: '#' },
    });
    expect(ports).toHaveLength(1);
  });

  it('stops a run still going when a newer one comes, and starts a fresh worker for it', async () => {
    const { regex, ports, setup } = client({ stuck: true });
    const older = regex.run({ ...BODY, text: 'stuck' });
    setup.stuck = false;
    const newer = regex.run({ ...BODY, text: '4' });
    expect(await failureOf(older)).toEqual({ code: 'superseded' });
    expect(ports[0]?.terminated).toBe(true);
    expect(await newer).toMatchObject({ ok: true, run: { replaced: '#' } });
    expect(ports).toHaveLength(2);
  });

  it('stops the worker past the time limit, and says so', async () => {
    vi.useFakeTimers();
    const { regex, ports, setup } = client({ limitMs: 1500, stuck: true });
    const failure = failureOf(regex.run({ ...BODY, source: '(a+)+$' }));
    await vi.advanceTimersByTimeAsync(1499);
    expect(ports[0]?.terminated).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await failure).toEqual({ code: 'timeout', limitMs: 1500 });
    expect(ports[0]?.terminated).toBe(true);
    // The next run goes to a fresh worker.
    setup.stuck = false;
    vi.useRealTimers();
    expect(await regex.run(BODY)).toMatchObject({ ok: true });
    expect(ports).toHaveLength(2);
  });

  it('fails the run when the worker crashes, then starts again', async () => {
    const { regex, ports, setup } = client({ stuck: true });
    const run = regex.run(BODY);
    ports[0]?.crash();
    expect(await failureOf(run)).toEqual({ code: 'worker-failed' });
    setup.stuck = false;
    expect(await regex.run(BODY)).toMatchObject({ ok: true });
    expect(ports).toHaveLength(2);
  });

  it('fails at once when the browser cannot start a worker', async () => {
    const regex = new RegexWorkerClient(() => {
      throw new Error('No Worker here');
    });
    expect(await failureOf(regex.run(BODY))).toEqual({ code: 'worker-failed' });
  });

  it('stops the worker when the page closes', async () => {
    const { regex, ports } = client({ stuck: true });
    const run = regex.run(BODY);
    regex.dispose();
    expect(await failureOf(run)).toEqual({ code: 'superseded' });
    expect(ports[0]?.terminated).toBe(true);
  });
});
