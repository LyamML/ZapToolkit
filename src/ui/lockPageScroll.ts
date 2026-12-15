/**
 * Stops the page from scrolling behind a window anchored to it (the wheel over a modal
 * backdrop still scrolls the inert page). Keeps the place of the scroll bar when there was
 * one, so nothing moves sideways. Returns what gives the page its scroll back.
 */
export function lockPageScroll(root: HTMLElement = document.documentElement): () => void {
  const hadScrollBar = window.innerWidth - root.clientWidth > 0;
  const { overflow, scrollbarGutter } = root.style;
  root.style.overflow = 'hidden';
  if (hadScrollBar) root.style.scrollbarGutter = 'stable';
  return () => {
    root.style.overflow = overflow;
    root.style.scrollbarGutter = scrollbarGutter;
  };
}
