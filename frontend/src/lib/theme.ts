import type { BoardTheme } from "./types";

/** Square colours per board theme. The theme's name is the catalogue key boardTheme.<theme>. */
export const BOARD_THEMES: Record<BoardTheme, { light: string; dark: string }> = {
  ivory: { light: "#ece4d2", dark: "#9a7b5c" },
  walnut: { light: "#e6cfa7", dark: "#a2714c" },
  slate: { light: "#dfe3e8", dark: "#6f7e92" },
};
