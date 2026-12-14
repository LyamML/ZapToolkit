import { afterEach, describe, expect, it, vi } from 'vitest';

import { TextInspector } from '../engines/unicode/TextInspector';
import type {
  CharactersFailure,
  CharactersRequest,
  CharactersWorkerMessage,
} from './charactersProtocol';
import {
  CHARACTERS_TIME_LIMITS,
  CharactersWorkerClient,
  CharactersWorkerError,
  type CharactersWorkerPort,
} from './CharactersWorkerClient';
import { CharactersWorkerHost, transferablesOf } from './CharactersWorkerHost';

describe('CharactersWorkerHost', () => {
  it('analyses a text', () => {
    const response = new CharactersWorkerHost().handle({
      type: 'inspect',
      text: 'a\u00a0b',
      id: 1,
    });
    expect(response).toMatchObject({
      id: 1,
      ok: true,
      result: { lengths: { graphemes: 3 }, kinds: [{ kind: 'nbsp', count: 1 }] },
    });
  });

  it('cleans a text', () => {
    const response = new CharactersWorkerHost().handle({
      type: 'clean',
      text: 'a\u200bb',
      action: { type: 'remove-invisible' },
      id: 2,
    });
    expect(response).toEqual({
      id: 2,
      ok: true,
      result: { text: 'ab', changed: true, count: 1 },
    });
  });

  it('never sends a stack trace or the text back', () => {
    const analyse = vi.spyOn(TextInspector.prototype, 'analyse').mockImplementation(() => {
      throw new Error('secret text');
    });
    expect(new CharactersWorkerHost().handle({ type: 'inspect', text: 'secret', id: 3 })).toEqual({
      id: 3,
      ok: false,
      failure: { code: 'worker-failed' },
    });
    analyse.mockRestore();
  });

  it('moves the positions of an analysis, and nothing else', () => {
    const host = new CharactersWorkerHost();
    expect(transferablesOf(host.handle({ type: 'inspect', text: 'abc', id: 1 }))).toHaveLength(1);
    expect(
      transferablesOf(
        host.handle({ type: 'clean', text: 'a', action: { type: 'plain-spaces' }, id: 2 }),
      ),
    ).toEqual([]);
    expect(transferablesOf({ id: 3, ok: false, failure: { code: 'superseded' } })).toEqual([]);
  });
});

/** Stands in for a real Worker: same message flow, same thread. */
class InProcessPort implements CharactersWorkerPort {
  terminated = false;
  silent = false;
  private message: ((event: MessageEvent<CharactersWorkerMessage>) => void) | undefined;

  constructor(private readonly host: CharactersWorkerHost) {}

  postMessage(request: CharactersRequest): void {
    this.send({ id: request.id, kind: 'started' });
    if (!this.silent) this.send(this.host.handle(request));
  }

  addEventListener(
    type: 'message' | 'error',
    listener: (event: MessageEvent<CharactersWorkerMessage>) => void,
  ): void {
    if (type === 'message') this.message = listener;
  }

  terminate(): void {
    this.terminated = true;
  }

  private send(message: CharactersWorkerMessage): void {
    if (!this.terminated) {
      this.message?.({ data: message } as MessageEvent<CharactersWorkerMessage>);
    }
  }
}

async function failureOf(promise: Promise<unknown>): Promise<CharactersFailure> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof CharactersWorkerError) return error.failure;
    throw error;
  }
  throw new Error('Expected a failure');
}

const inspect = (text: string) => ({ type: 'inspect' as const, text });

describe('CharactersWorkerClient', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives the result of a request', async () => {
    const client = new CharactersWorkerClient(() => new InProcessPort(new CharactersWorkerHost()));
    const analysis = await client.request(inspect('abc'));
    expect(analysis.lengths.codePoints).toBe(3);
    const cleaned = await client.request({
      type: 'clean',
      text: 'a\u00a0b',
      action: { type: 'plain-spaces' },
    });
    expect(cleaned.text).toBe('a b');
  });

  it('drops the older request of a kind when a newer one comes: the latest wins', async () => {
    const port = new InProcessPort(new CharactersWorkerHost());
    port.silent = true;
    const client = new CharactersWorkerClient(() => port);
    const first = failureOf(client.request(inspect('a')));
    const second = failureOf(client.request(inspect('b')));
    expect(await first).toEqual({ code: 'superseded' });
    client.dispose();
    expect(await second).toEqual({ code: 'worker-failed' });
  });

  it('stops a worker that takes too long, and says so', async () => {
    vi.useFakeTimers();
    const port = new InProcessPort(new CharactersWorkerHost());
    port.silent = true;
    const client = new CharactersWorkerClient(() => port);
    const failure = failureOf(client.request(inspect('a')));
    await vi.advanceTimersByTimeAsync(CHARACTERS_TIME_LIMITS.inspect + 1);
    expect(await failure).toEqual({ code: 'timeout', kind: 'inspect' });
    expect(port.terminated).toBe(true);
  });
});
