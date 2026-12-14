import { Hasher, type HashOptions, type HashResults } from '../../engines/hash/Hashes';
import { toHex } from '../../engines/hash/HashFormat';
import { HashesSession, type HashesState } from './HashesSession';

const SHA256_ABC = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

function session(hasher = new Hasher(globalThis.crypto.subtle), mode: 'text' | 'file' = 'text') {
  return new HashesSession({ hasher }, mode);
}

/** Waits for the session to have done its work. */
function done(store: HashesSession): Promise<Extract<HashesState['work'], { status: 'done' }>> {
  return vi.waitFor(() => {
    const work = store.getState().work;
    if (work.status !== 'done') throw new Error(work.status);
    return work;
  });
}

const hex = (results: HashResults, algorithm: keyof HashResults): string => {
  const bytes = results[algorithm];
  return bytes === undefined ? '' : toHex(bytes);
};

describe('HashesSession', () => {
  it('waits for a text, then hashes it as it changes', async () => {
    const store = session();
    expect(store.getState().work.status).toBe('idle');
    store.setText('abc');
    expect(hex((await done(store)).results, 'sha256')).toBe(SHA256_ABC);
    store.setText('');
    expect(store.getState().work.status).toBe('idle');
  });

  it('turns hashes into HMACs with a key', async () => {
    const store = session();
    store.setText('what do ya want for nothing?');
    store.setKey('Jefe');
    const work = await done(store);
    expect(work.hmac).toBe(true);
    expect(hex(work.results, 'md5')).toBe('750c783e6ab0b503eaa86e310a5db738');
    expect(work.results.crc32).toBeUndefined();
  });

  it('hashes a file, showing its name and size but never its bytes', async () => {
    const store = session(undefined, 'file');
    expect(store.getState().work.status).toBe('idle');
    store.setFile(new File(['abc'], 'abc.txt'));
    expect(store.getState().file).toEqual({ name: 'abc.txt', size: 3 });
    expect(store.getState().work.status).toBe('hashing');
    expect(hex((await done(store)).results, 'sha256')).toBe(SHA256_ABC);
    expect(JSON.stringify(store.getState())).not.toContain('"abc"');
  });

  it('keeps the text and the file apart when the mode changes', async () => {
    const store = session();
    store.setText('abc');
    await done(store);
    store.setMode('file');
    expect(store.getState().work.status).toBe('idle');
    store.setMode('text');
    expect(hex((await done(store)).results, 'sha256')).toBe(SHA256_ABC);
  });

  it('drops the result of an older input', async () => {
    let release: (() => void) | undefined;
    const calls: string[] = [];
    const real = new Hasher(globalThis.crypto.subtle);
    const slow = {
      hash: async (source: Uint8Array | Blob, options: HashOptions) => {
        const text = new TextDecoder().decode(source as Uint8Array);
        calls.push(text);
        if (text === 'old') {
          await new Promise<void>((resolve) => {
            release = resolve;
          });
        }
        return real.hash(source, options);
      },
    } as unknown as Hasher;
    const store = session(slow);
    store.setText('old');
    store.setText('abc');
    expect(hex((await done(store)).results, 'sha256')).toBe(SHA256_ABC);
    release?.();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(hex((await done(store)).results, 'sha256')).toBe(SHA256_ABC);
    expect(calls).toEqual(['old', 'abc']);
  });

  it('says why a hash failed', async () => {
    const store = session(new Hasher(undefined), 'text');
    store.setText('abc');
    await vi.waitFor(() => {
      expect(store.getState().work).toEqual({ status: 'failed', reason: 'no-crypto' });
    });
    const broken = { hash: () => Promise.reject(new Error('gone')) } as unknown as Hasher;
    const other = session(broken, 'file');
    other.setFile(new File(['x'], 'x'));
    await vi.waitFor(() => {
      expect(other.getState().work).toEqual({ status: 'failed', reason: 'unreadable' });
    });
  });

  it('clears the input of the mode, the key and the expected hash', async () => {
    const store = session();
    store.setText('abc');
    store.setKey('k');
    store.setExpected(SHA256_ABC);
    store.setFormat('base64');
    await done(store);
    store.clear();
    expect(store.getState()).toMatchObject({ text: '', key: '', expected: '', format: 'base64' });
    expect(store.getState().work.status).toBe('idle');
    const files = session(undefined, 'file');
    files.setFile(new File(['abc'], 'abc.txt'));
    files.clear();
    expect(files.getState().file).toBeUndefined();
  });

  it('tells its listeners, until they leave, and stops on dispose', async () => {
    const store = session();
    const listener = vi.fn();
    const leave = store.subscribe(listener);
    store.setText('abc');
    expect(listener).toHaveBeenCalled();
    leave();
    listener.mockClear();
    store.setText('abcd');
    store.dispose();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(listener).not.toHaveBeenCalled();
    expect(store.getState().work.status).not.toBe('done');
  });
});
