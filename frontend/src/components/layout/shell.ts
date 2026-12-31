import { ChartLine, Clapperboard, FileUp, Library } from "lucide-react";
import { createContext, useContext, useEffect } from "react";
import type { MenuItem } from "../ui/Menu";

/**
 * What the studio bar shows (SCREEN_MAP §2): below 640 px, a studio screen (the analysis Studio, the Video
 * Studio) replaces the top bar with a 48 px bar of its own: back, the game's title, and "More".
 */
export interface StudioBarConfig {
  title: string;
  back: { to: string; label: string };
  /** The screen's actions that do not fit on a phone, such as share, video and flip. */
  actions: MenuItem[];
}

export const StudioBarContext = createContext<(config: StudioBarConfig | null) => void>(() => undefined);

/**
 * Makes the current page a studio screen while it is shown. Pass a memoised config: a new object on every
 * render would update the shell on every render.
 */
export function useStudioBar(config: StudioBarConfig | null) {
  const set = useContext(StudioBarContext);
  useEffect(() => {
    set(config);
    return () => set(null);
  }, [config, set]);
}

/** The four sections of the signed-in app, in the top bar and the tab bar (SCREEN_MAP §2). */
export const SECTIONS = [
  { to: "/dashboard", key: "nav.games", icon: Library, prefixes: ["/dashboard", "/games/"] },
  { to: "/import", key: "nav.import", icon: FileUp, prefixes: ["/import"] },
  { to: "/insights", key: "nav.insights", icon: ChartLine, prefixes: ["/insights"] },
  { to: "/videos", key: "nav.videos", icon: Clapperboard, prefixes: ["/videos"] },
] as const;

/** The section a path belongs to: a game and its video belong to Games. */
export function sectionOf(pathname: string): string | null {
  return SECTIONS.find((s) => s.prefixes.some((p) => pathname === p || pathname.startsWith(p)))?.to ?? null;
}
