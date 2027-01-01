import { useEffect, useEffectEvent, useState } from "react";

const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;

/**
 * Takes files dropped anywhere on the page. Without it the browser opens a file that misses the drop area and
 * leaves the page, with everything typed on it. While `enabled` is false a dropped file is refused, still
 * without leaving. Dragged text is left alone, so it can be dropped into a field as usual.
 *
 * Returns whether a file is being dragged over the page.
 */
export function useFileDrop(onFiles: (files: File[]) => void, enabled: boolean): boolean {
  const [dragging, setDragging] = useState(false);

  const onDragOver = useEffectEvent((event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = enabled ? "copy" : "none";
    setDragging(enabled);
  });
  const onDragLeave = useEffectEvent((event: DragEvent) => {
    // Moving between elements fires dragleave too; only leaving the window has no related target.
    if (event.relatedTarget === null) setDragging(false);
  });
  const onDrop = useEffectEvent((event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    setDragging(false);
    if (enabled) onFiles([...(event.dataTransfer?.files ?? [])]);
  });

  useEffect(() => {
    const over = (event: DragEvent) => onDragOver(event);
    const leave = (event: DragEvent) => onDragLeave(event);
    const drop = (event: DragEvent) => onDrop(event);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, []);

  return dragging;
}
