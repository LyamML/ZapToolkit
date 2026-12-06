import { clearToolData } from '../../app/local/toolData';
import { SignatureStore } from './SignatureStore';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

describe('SignatureStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('keeps a signature only when asked, and forgets it (A8)', () => {
    const store = new SignatureStore(window.localStorage);
    expect(store.get()).toBeUndefined();
    expect(store.keep(PNG)).toBe(true);
    expect(store.get()).toBe(PNG);
    store.forget();
    expect(store.get()).toBeUndefined();
  });

  it('refuses anything that is not a PNG data URL', () => {
    const store = new SignatureStore(window.localStorage);
    expect(store.keep('javascript:alert(1)')).toBe(false);
    expect(store.get()).toBeUndefined();
    window.localStorage.setItem('zap.tool.pdf-editor.signature', '<svg onload=x>');
    expect(store.get()).toBeUndefined();
  });

  it('is erased with the other local data of the tools (D-036)', () => {
    window.localStorage.setItem('zap.theme', 'dark');
    new SignatureStore(window.localStorage).keep(PNG);
    clearToolData(window.localStorage);
    expect(new SignatureStore(window.localStorage).get()).toBeUndefined();
    expect(window.localStorage.getItem('zap.theme')).toBe('dark');
  });

  it('says when a signature is too big or the storage refuses it', () => {
    const store = new SignatureStore(window.localStorage);
    expect(store.keep(`data:image/png;base64,${'A'.repeat(2_000_001)}`)).toBe(false);
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
      removeItem: () => undefined,
    } as unknown as Storage;
    expect(new SignatureStore(full).keep(PNG)).toBe(false);
  });

  it('works without a storage', () => {
    const store = new SignatureStore(undefined);
    expect(store.keep(PNG)).toBe(false);
    store.forget();
    expect(store.get()).toBeUndefined();
  });
});
