/**
 * Global notifications (toasts): short, after-the-fact messages about something the user did, such as a deleted
 * game or a setting that could not be saved (docs/design/DESIGN_SYSTEM.md §8). They never carry the only copy
 * of an error the user must act on: a form still shows its own errors in place.
 *
 * The store is plain zustand so code outside React (a mutation's callback) can call `notify()`.
 */
import { create } from "zustand";

export type NoticeTone = "success" | "info" | "error";

export interface Notice {
  id: number;
  tone: NoticeTone;
  message: string;
}

/** How long a notice stays, in ms. Errors stay longer; hovering or focusing a notice pauses its timer. */
export const NOTICE_MS: Record<NoticeTone, number> = { success: 5000, info: 5000, error: 9000 };
/** At most this many at once; the oldest leaves first. */
export const MAX_NOTICES = 3;

interface NotificationState {
  notices: Notice[];
  push: (tone: NoticeTone, message: string) => number;
  dismiss: (id: number) => void;
  clear: () => void;
}

let nextId = 1;

export const useNotifications = create<NotificationState>()((set) => ({
  notices: [],
  push: (tone, message) => {
    const id = nextId++;
    set((state) => {
      // The same message twice in a row (a double click) shows once.
      const rest = state.notices.filter((n) => !(n.message === message && n.tone === tone));
      return { notices: [...rest, { id, tone, message }].slice(-MAX_NOTICES) };
    });
    return id;
  },
  dismiss: (id) => set((state) => ({ notices: state.notices.filter((n) => n.id !== id) })),
  clear: () => set({ notices: [] }),
}));

/** Shows a notice; returns its id. The message must already be translated. */
export function notify(tone: NoticeTone, message: string): number {
  return useNotifications.getState().push(tone, message);
}
