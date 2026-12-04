import { TaskQueue } from './TaskQueue';

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve = (): void => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('TaskQueue', () => {
  it('runs at most the given number of tasks at once', async () => {
    const queue = new TaskQueue(2);
    const gates = [deferred(), deferred(), deferred()];
    let running = 0;
    let peak = 0;

    const results = gates.map((gate, index) =>
      queue.run(async () => {
        running += 1;
        peak = Math.max(peak, running);
        await gate.promise;
        running -= 1;
        return index;
      }),
    );
    for (const gate of gates) {
      gate.resolve();
    }

    expect(await Promise.all(results)).toEqual([0, 1, 2]);
    expect(peak).toBe(2);
  });

  it('keeps going after a task fails', async () => {
    const queue = new TaskQueue(1);

    await expect(queue.run(() => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    await expect(queue.run(() => Promise.resolve('next'))).resolves.toBe('next');
  });

  it('rejects a concurrency below one', () => {
    expect(() => new TaskQueue(0)).toThrow(RangeError);
  });
});

describe('TaskQueue fairness', () => {
  it('never lets a new caller jump ahead of a waiting task', async () => {
    const queue = new TaskQueue(1);
    const order: string[] = [];
    const gate = deferred();

    const first = queue.run(async () => {
      await gate.promise;
      order.push('first');
    });
    const second = queue.run(() => {
      order.push('second');
      return Promise.resolve();
    });
    gate.resolve();
    await first;
    const third = queue.run(() => {
      order.push('third');
      return Promise.resolve();
    });
    await Promise.all([second, third]);

    expect(order).toEqual(['first', 'second', 'third']);
  });
});
