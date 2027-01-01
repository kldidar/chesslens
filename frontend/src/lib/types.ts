/** Shapes of the Django JSON API. Keep in sync with backend serializers. */

export type Side = "white" | "black";
export type ExplanationLevel = "beginner" | "intermediate" | "advanced";
export type BoardTheme = "ivory" | "walnut" | "slate";
/** Languages the server writes account emails in (ADR-0009). */
export type EmailLanguage = "en" | "ru";
/** The interface language saved on the account; "" until the user chooses one (the device decides). */
export type AccountLanguage = "en" | "ru" | "";

export interface User {
  email: string;
  display_name: string;
  player_aliases: string[];
  explanation_level: ExplanationLevel;
  board_theme: BoardTheme;
  language: AccountLanguage;
  date_joined: string;
}

/** White-relative evaluation. `mate: 0` + `winner` means the position is checkmate. */
export interface Eval {
  cp: number | null;
  mate: number | null;
  winner: Side | null;
}

export type JobStatus = "queued" | "running" | "completed" | "failed" | "cancelled";

export interface SideSummary {
  moves: number;
  accuracy: number | null;
  acpl: number | null;
  acpl_sample: number;
  counts: Record<Classification, number>;
}

export interface AnalysisSummary {
  white: SideSummary;
  black: SideSummary;
  key_moments: number[];
}

export interface AnalysisBrief {
  id: string;
  game_id: string;
  status: JobStatus;
  preset: string;
  engine: string;
  positions_done: number;
  positions_total: number;
  progress: number;
  cache_hits: number;
  error: { code: string; message: string } | null;
  summary: AnalysisSummary | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

export interface EngineLine {
  rank: number;
  eval: Eval;
  moves_uci: string[];
  moves_san: string[];
  depth: number;
}

export interface PositionReport {
  ply: number;
  fen: string;
  eval: Eval;
  best_move: string | null;
  depth: number;
  terminal: string | null;
  lines: EngineLine[];
}

export type Classification = "best" | "excellent" | "good" | "inaccuracy" | "mistake" | "blunder" | "forced";

export type MoveFlag =
  "missed_mate" | "allowed_mate" | "missed_opportunity" | "critical" | "only_move" | "defensive_resource" | "swing";

export type Phase = "opening" | "middlegame" | "endgame";

export interface TacticalAnnotation {
  motif: string;
  line: "played" | "best";
  confidence: "engine_confirmed" | "heuristic";
  description: string;
  squares: string[];
  arrows: [string, string][];
  evidence: Record<string, unknown>;
}

export interface MoveReport {
  id: number;
  ply: number;
  color: Side;
  played: { uci: string; san: string };
  best: { uci: string; san: string } | null;
  eval_before: Eval;
  eval_after: Eval;
  played_eval_source: "best" | "multipv" | "next_position";
  win_before: number;
  win_after: number;
  win_loss: number;
  cp_loss: number | null;
  accuracy: number;
  classification: Classification;
  flags: MoveFlag[];
  phase: Phase;
  annotations: TacticalAnnotation[];
}

export interface AnalysisReport extends AnalysisBrief {
  config: Record<string, unknown>;
  positions: PositionReport[];
  moves: MoveReport[];
}

export interface Preset {
  name: string;
  depth: number;
  multipv: number;
  label: string;
  description: string;
}

export interface GameMove {
  ply: number;
  san: string;
  uci: string;
  fen_after: string;
  clock_seconds: number | null;
  /** The comment after the move, without `[%…]` commands; "" when none. The owner's note: never shared. */
  comment: string;
  /** Numeric annotation glyphs (`$1` → 1), in the order written. */
  nags: number[];
}

export interface GameSummary {
  id: string;
  /** The owner's own name for the game, or "". Never shared. */
  title: string;
  white: string;
  black: string;
  white_elo: number | null;
  black_elo: number | null;
  result: string;
  event: string;
  site: string;
  date: string;
  eco: string;
  opening: string;
  time_control: string;
  ply_count: number;
  final_status: string;
  user_color: Side | null;
  created_at: string;
  latest_analysis: AnalysisBrief | null;
}

export interface GameDetail extends GameSummary {
  round: string;
  termination: string;
  initial_fen: string;
  headers: Record<string, string>;
  has_clock_data: boolean;
  /** The comment before the first move, or "". */
  intro_comment: string;
  /** The stored game written out as PGN: tags, mainline, comments and NAGs (no clock commands). */
  pgn: string;
  moves: GameMove[];
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/** A problem the parser found in one game (API contract §3.3). `message` is in the request's language. */
export interface ImportIssue {
  code: string;
  severity: "error" | "warning";
  message: string;
  ply: number | null;
  params: Record<string, string | number>;
}

export interface PreviewGame {
  index: number;
  white: string;
  black: string;
  white_elo: number | null;
  black_elo: number | null;
  event: string;
  site: string;
  date: string;
  result: string;
  eco: string;
  opening: string;
  time_control: string;
  ply_count: number;
  final_status: string;
  has_clock: boolean;
  is_valid: boolean;
  issues: ImportIssue[];
  preview_san: string[];
  /** The id of the user's game that is this same game (ADR-0020), or null. */
  in_library: string | null;
}

export interface ImportPreview {
  import_id: string;
  filename: string;
  games: PreviewGame[];
  truncated: boolean;
  max_games: number;
}

/** What a commit did with each selected index: `created` is false when the user already had the game. */
export interface CommittedGame {
  index: number;
  game_id: string;
  created: boolean;
}

export interface ImportCommit {
  /** Each game once, in index order. */
  games: GameSummary[];
  results: CommittedGame[];
}

export interface ProbeLine {
  eval: Eval;
  moves_uci: string[];
  moves_san: string[];
  depth: number;
}

export type ProbeResult =
  | { status: "pending"; fen: string }
  | { status: "completed"; fen: string; terminal: string | null; eval: Eval | null; lines: ProbeLine[] };

// --- AI coach -----------------------------------------------------------------------------------
export type Difficulty = "Beginner" | "Intermediate" | "Advanced";

export interface CoachContent {
  headline: string;
  what_happened: string;
  why_mistake: string;
  what_to_play: string;
  overlooked: string;
  how_to_improve: string;
  recommended_move: string;
  cited_lines: { origin: "before" | "after"; moves: string[] }[];
  difficulty: Difficulty;
  difficulty_reason: string;
}

export interface CoachExplanation {
  id: string;
  ply: number;
  level: ExplanationLevel;
  status: JobStatus;
  source: "ai" | "engine" | null;
  provider: string | null;
  model: string | null;
  content: CoachContent | null;
  /** True only when every move, line and number in the text was checked against the engine data. */
  engine_checked: boolean;
  checks: { moves: number; lines: number; numbers: number; rejected_drafts: number };
  fallback_reason: string | null;
  fallback_message: string | null;
  updated_at: string;
}

export interface CoachStatus {
  provider: string;
  configured: boolean;
  model: string;
  reason: string;
}

// --- Video generator ------------------------------------------------------------------------------
export type VideoAspect = "landscape" | "portrait" | "square";
export type VideoSpeed = "slow" | "normal" | "fast";
export type RenderStage = "queued" | "preparing" | "rendering" | "finalizing" | "done";

export interface VideoConfig {
  aspect: VideoAspect;
  title: string;
  theme: BoardTheme;
  speed: VideoSpeed;
  orientation: "auto" | "white" | "black";
  /** Plies of the moments to feature; null = chosen automatically by importance. */
  moments: number[] | null;
  max_moments: number;
  target_duration: number;
  explanations: boolean;
  best_line: boolean;
  level: ExplanationLevel;
}

export interface VideoPlanInfo {
  duration_seconds: number;
  frames: number;
  fps: number;
  moments: number[];
  dropped_moments: number[];
  condensed: boolean;
  seconds_per_move: number;
  featured: { ply: number; label: string; kind: string; source: "ai" | "engine" }[];
}

export interface VideoCandidate {
  ply: number;
  label: string;
  classification: Classification;
  kind: string;
  win_loss: number;
  headline: string;
}

export interface VideoPlanResponse {
  plan: VideoPlanInfo | null;
  error: { code: string; message: string } | null;
  candidates: VideoCandidate[];
  max_duration_seconds: number;
}

export interface VideoRender {
  id: string;
  run_id: string;
  game_id: string;
  status: JobStatus;
  stage: RenderStage;
  progress: { frames_done: number; frames_total: number; percent: number };
  config: VideoConfig;
  plan: Partial<VideoPlanInfo>;
  width: number;
  height: number;
  fps: number;
  duration_seconds: number | null;
  file_size: number | null;
  error: { code: string; message: string } | null;
  created_at: string;
  finished_at: string | null;
  expires_at: string | null;
  expired: boolean;
  file_url: string | null;
  download_url: string | null;
}

/* ------------------------------------------------------------ analytics */

export type Evidence = "none" | "observation" | "pattern" | "not_measured";
export type Outcome = "win" | "draw" | "loss" | "unfinished";
export type TrendStatus = "insufficient_data" | "improving" | "declining" | "no_clear_trend";
export type InsightsLast = "10" | "25" | "50" | "all";

export interface InsightExample {
  game_id: string;
  game_title: string;
  ply: number;
  san: string;
  classification: Classification;
  phase: string;
}

export interface ClockBlock {
  moves: number;
  serious_errors: number;
  per_100_moves: number | null;
  interval: [number, number] | null;
}

export interface InsightCategory {
  key: string;
  label: string;
  definition: string;
  measured: boolean;
  evidence: Evidence;
  advice?: string;
  summary?: string;
  occurrences?: number;
  games_with?: number;
  games_applicable?: number;
  moves_applicable?: number;
  per_100_moves?: number | null;
  share_of_games?: number | null;
  share_interval?: [number, number] | null;
  examples?: InsightExample[];
  clock_comparison?: { low_clock: ClockBlock; otherwise: ClockBlock; clearly_worse_when_low: boolean } | null;
}

export interface PlayerReport {
  filters: { color: "white" | "black" | null; last: number | null };
  sample: {
    games: number;
    moves: number;
    excluded: { side_unknown: number; not_analysed: number };
    pattern_min_games: number;
    trend_min_games: number;
    enough_for_patterns: boolean;
  };
  accuracy: { mean: number | null; min: number | null; max: number | null };
  results: Record<Outcome, number>;
  errors: {
    counts: Record<"inaccuracy" | "mistake" | "blunder", number>;
    per_100_moves: Record<"inaccuracy" | "mistake" | "blunder", number | null>;
  };
  phases: {
    phase: "opening" | "middlegame" | "endgame";
    games: number;
    moves: number;
    accuracy: number | null;
    counts: Record<"inaccuracy" | "mistake" | "blunder", number>;
    serious_per_100_moves: number | null;
    serious_interval: [number, number] | null;
  }[];
  timeline: {
    game_id: string;
    title: string;
    date: string;
    date_source: "played" | "imported";
    color: "white" | "black";
    outcome: Outcome;
    accuracy: number | null;
    serious_errors: number;
    moves: number;
  }[];
  trend: {
    status: TrendStatus;
    games: number;
    min_games: number;
    slope_per_game: number | null;
    interval: [number, number] | null;
    summary: string;
  };
  openings: {
    opening: string;
    eco: string;
    color: "white" | "black";
    games: number;
    results: Record<"win" | "draw" | "loss", number>;
    opening_accuracy: number | null;
    opening_serious_errors: number;
    game_ids: string[];
  }[];
  categories: InsightCategory[];
  priorities: {
    key: string;
    label: string;
    evidence: Evidence;
    summary: string;
    advice: string;
    examples: InsightExample[];
  }[];
}

/* ---------------------------------------------------------------- sharing */

export type ShareExpiryDays = 1 | 7 | 30;

/** One of the owner's public links. */
export interface ShareLink {
  id: string;
  token: string;
  /** Site-relative URL of the public page, e.g. "/s/<token>". */
  path: string;
  game_id: string;
  game_title: string;
  run_id: string;
  preset: string;
  video_id: string | null;
  video_available: boolean;
  hide_names: boolean;
  expires_at: string | null;
  expired: boolean;
  view_count: number;
  last_viewed_at: string | null;
  created_at: string;
}

export interface CreateShareInput {
  game_id: string;
  run_id?: string;
  video_id?: string | null;
  hide_names: boolean;
  expires_in_days: ShareExpiryDays | null;
}

/** The allow-listed game fields a public link exposes (names are "White"/"Black" when hidden). */
export type PublicGame = Pick<
  GameDetail,
  | "white"
  | "black"
  | "white_elo"
  | "black_elo"
  | "event"
  | "site"
  | "round"
  | "date"
  | "result"
  | "termination"
  | "final_status"
  | "eco"
  | "opening"
  | "time_control"
  | "initial_fen"
  | "ply_count"
  | "has_clock_data"
  | "moves"
>;

export interface PublicShare {
  share: { hide_names: boolean; created_at: string; expires_at: string | null };
  game: PublicGame;
  report: Omit<AnalysisReport, "id" | "game_id" | "cache_hits">;
  /** Saved, finished explanations only; a public viewer cannot generate new ones. */
  explanations: Omit<CoachExplanation, "id">[];
  video: { width: number; height: number; duration_seconds: number | null } | null;
}
