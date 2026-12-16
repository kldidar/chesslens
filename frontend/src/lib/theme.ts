import type { BoardTheme } from "./types";

export const BOARD_THEMES: Record<BoardTheme, { light: string; dark: string; label: string }> = {
  ivory: { light: "#ece4d2", dark: "#9a7b5c", label: "Ivory" },
  walnut: { light: "#e6cfa7", dark: "#a2714c", label: "Walnut" },
  slate: { light: "#dfe3e8", dark: "#6f7e92", label: "Slate" },
};
