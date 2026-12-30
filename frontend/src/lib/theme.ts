import { BOARD_THEMES as BOARD_THEME_TOKENS } from "../styles/tokens.gen";
import type { BoardTheme } from "./types";

/**
 * Square colours per board theme, from docs/design/tokens.json (color.board-theme), which the video renderer
 * also reads (DUP-1). The theme's name is the catalogue key boardTheme.<theme>.
 */
export const BOARD_THEMES: Readonly<Record<BoardTheme, { readonly light: string; readonly dark: string }>> =
  BOARD_THEME_TOKENS;
