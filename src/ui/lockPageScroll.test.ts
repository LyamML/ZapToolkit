import { lockPageScroll } from './lockPageScroll';

describe('lockPageScroll', () => {
  it('hides the overflow, keeps the scroll bar place, then puts both back', () => {
    const root = document.createElement('div');
    root.style.overflow = 'auto';
    Object.defineProperty(root, 'clientWidth', { value: window.innerWidth - 15 });
    const unlock = lockPageScroll(root);
    expect(root.style.overflow).toBe('hidden');
    expect(root.style.scrollbarGutter).toBe('stable');
    unlock();
    expect(root.style.overflow).toBe('auto');
    expect(root.style.scrollbarGutter).toBe('');
  });

  it('adds no gutter to a page without a scroll bar', () => {
    const root = document.createElement('div');
    Object.defineProperty(root, 'clientWidth', { value: window.innerWidth });
    const unlock = lockPageScroll(root);
    expect(root.style.scrollbarGutter).toBe('');
    unlock();
    expect(root.style.overflow).toBe('');
  });
});
