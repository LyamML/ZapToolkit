import { useState, type DragEvent } from 'react';

/** Drop handlers for an area that takes files dragged from the computer. */
export function useFileDrop(
  onFiles: (files: File[]) => void,
  disabled: boolean,
): {
  readonly dragging: boolean;
  readonly handlers: {
    readonly onDragOver: (event: DragEvent<HTMLElement>) => void;
    readonly onDragLeave: (event: DragEvent<HTMLElement>) => void;
    readonly onDrop: (event: DragEvent<HTMLElement>) => void;
  };
} {
  const [dragging, setDragging] = useState(false);
  return {
    dragging,
    handlers: {
      onDragOver: (event) => {
        if (!disabled && event.dataTransfer.types.includes('Files')) {
          event.preventDefault();
          setDragging(true);
        }
      },
      onDragLeave: (event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          setDragging(false);
        }
      },
      onDrop: (event) => {
        setDragging(false);
        const files = [...event.dataTransfer.files];
        if (files.length > 0 && !disabled) {
          event.preventDefault();
          onFiles(files);
        }
      },
    },
  };
}
