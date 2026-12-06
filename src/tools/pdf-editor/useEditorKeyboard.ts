import { useEffect, useRef } from 'react';

import type { EditorToolName } from './aliases';
import { inDialog, isTyping } from './editorHelpers';

const TOOL_KEYS: Readonly<Record<string, EditorToolName>> = {
  v: 'select',
  e: 'replace',
  t: 'addText',
  i: 'image',
  s: 'signature',
  w: 'whiteout',
  f: 'fill',
  a: 'annotate',
};

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

/** What the shortcuts of the editor do (spec § 6); the editor gives fresh ones each render. */
export interface EditorKeys {
  readonly find: () => void;
  readonly save: () => void;
  readonly undo: () => void;
  readonly redo: () => void;
  readonly tool: (tool: EditorToolName) => void;
  /** The object chosen with the pointer, if any. */
  readonly selectedId: string | undefined;
  readonly duplicate: (id: string) => void;
  readonly remove: (id: string) => void;
  readonly move: (id: string, dx: number, dy: number, merge: boolean) => void;
  /** Escape: cancels what is in progress, else goes back to Select. */
  readonly escape: () => void;
  readonly zoom: (by: 1 | -1 | 0) => void;
  readonly page: (by: 1 | -1) => void;
}

/** Whether a key on this element may act on the object chosen on the page. */
function onPageArea(target: EventTarget | null): boolean {
  return (
    target === document.body ||
    target === document.documentElement ||
    (target instanceof Element && target.closest('.ed-canvas') !== null)
  );
}

/**
 * The shortcuts of the editor, on the whole page while a document is open. Nothing happens
 * while a modal window is open; letters and arrows do nothing in a field; a key already
 * handled by the element that has the focus (the toolbar, an object) is left alone.
 */
export function useEditorKeyboard(enabled: boolean, keys: EditorKeys): void {
  const latest = useRef(keys);
  useEffect(() => {
    latest.current = keys;
  });

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    function handleKey(event: KeyboardEvent): void {
      const current = latest.current;
      if (event.defaultPrevented || inDialog(event.target)) {
        return;
      }
      const control = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (control && key === 'f') {
        event.preventDefault();
        current.find();
        return;
      }
      if (control && key === 's') {
        event.preventDefault();
        current.save();
        return;
      }
      if (control && (key === '+' || key === '=' || key === '-' || key === '0')) {
        event.preventDefault();
        current.zoom(key === '-' ? -1 : key === '0' ? 0 : 1);
        return;
      }
      if (isTyping(event.target)) {
        return;
      }
      const selected = current.selectedId;
      const arrow = ARROWS[event.key];
      if (control && key === 'z' && !event.shiftKey) {
        event.preventDefault();
        current.undo();
      } else if (control && (key === 'y' || (key === 'z' && event.shiftKey))) {
        event.preventDefault();
        current.redo();
      } else if (control && key === 'd' && selected !== undefined) {
        event.preventDefault();
        current.duplicate(selected);
      } else if (!control && !event.altKey && TOOL_KEYS[key] !== undefined) {
        current.tool(TOOL_KEYS[key]);
      } else if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        selected !== undefined &&
        onPageArea(event.target)
      ) {
        event.preventDefault();
        current.remove(selected);
      } else if (arrow !== undefined && selected !== undefined && onPageArea(event.target)) {
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        current.move(selected, arrow[0] * step, arrow[1] * step, event.repeat);
      } else if (event.key === 'PageDown' || event.key === 'PageUp') {
        event.preventDefault();
        current.page(event.key === 'PageDown' ? 1 : -1);
      } else if (event.key === 'Escape') {
        current.escape();
      }
    }
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
    };
  }, [enabled]);
}
