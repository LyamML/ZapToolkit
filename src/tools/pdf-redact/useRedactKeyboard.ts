import { useEffect, useRef } from 'react';

import { inDialog, isTyping } from '../pdf-editor/editorHelpers';
import type { RedactTool } from './RedactToolBar';

const TOOL_KEYS: Readonly<Record<string, RedactTool>> = { v: 'select', x: 'zone' };

/** What the shortcuts of the tool do (spec § 2.2); the tool gives fresh ones each render. */
export interface RedactKeys {
  readonly find: () => void;
  readonly tool: (tool: RedactTool) => void;
  readonly undo: () => void;
  readonly redo: () => void;
  readonly zoom: (by: 1 | -1 | 0) => void;
  readonly page: (by: 1 | -1) => void;
  /** Delete: the zone chosen, when the focus is on the page area. */
  readonly removeSelected: () => void;
  readonly escape: () => void;
}

/**
 * The shortcuts of the tool, on the whole page while a document is open: V and X choose a
 * tool, Ctrl F searches, Ctrl Z and Ctrl Shift Z undo and redo, Delete removes the zone
 * chosen. Nothing happens while a window is open; letters do nothing in a field.
 */
export function useRedactKeyboard(enabled: boolean, keys: RedactKeys): void {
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
      if (control && (key === '+' || key === '=' || key === '-' || key === '0')) {
        event.preventDefault();
        current.zoom(key === '-' ? -1 : key === '0' ? 0 : 1);
        return;
      }
      if (isTyping(event.target)) {
        return;
      }
      if (control && key === 'z' && !event.shiftKey) {
        event.preventDefault();
        current.undo();
      } else if (control && (key === 'y' || (key === 'z' && event.shiftKey))) {
        event.preventDefault();
        current.redo();
      } else if (!control && !event.altKey && TOOL_KEYS[key] !== undefined) {
        current.tool(TOOL_KEYS[key]);
      } else if (event.key === 'PageDown' || event.key === 'PageUp') {
        event.preventDefault();
        current.page(event.key === 'PageDown' ? 1 : -1);
      } else if (event.key === 'Delete') {
        current.removeSelected();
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
