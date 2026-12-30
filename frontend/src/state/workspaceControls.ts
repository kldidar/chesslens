/** Keyboard shortcuts and autoplay shared by the game workspace and the public shared-game page. */
import { useEffect } from "react";
import { useWorkspace } from "./workspace";

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/** Global keyboard shortcuts for the workspace (←/→/Home/End/Space/F/Esc). */
export function useWorkspaceKeys() {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || isTypingTarget(event.target))
        return;
      const ws = useWorkspace.getState();
      const actions: Record<string, () => void> = {
        ArrowLeft: ws.prev,
        ArrowRight: ws.next,
        Home: ws.first,
        End: ws.last,
        f: ws.flip,
        F: ws.flip,
        Escape: ws.exitExploration,
        " ": () => ws.setAutoplay(!ws.autoplay),
      };
      const action = actions[event.key];
      if (!action) return;
      // Let buttons keep their own Space/Enter behaviour.
      if (event.key === " " && event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      action();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

export function useAutoplay() {
  const autoplay = useWorkspace((s) => s.autoplay);
  useEffect(() => {
    if (!autoplay) return;
    const id = window.setInterval(() => useWorkspace.getState().next(), 1100);
    return () => window.clearInterval(id);
  }, [autoplay]);
}
