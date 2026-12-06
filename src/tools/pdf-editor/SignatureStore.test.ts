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
    store.keep(PNG);
    expect(store.get()).toBe(PNG);
    store.forget();
    expect(store.get()).toBeUndefined();
  });

  it('refuses anything that is not a PNG data URL', () => {
    const store = new SignatureStore(window.localStorage);
    store.keep('javascript:alert(1)');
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

  it('works without a storage', () => {
    const store = new SignatureStore(undefined);
    store.keep(PNG);
    store.forget();
    expect(store.get()).toBeUndefined();
  });
});
