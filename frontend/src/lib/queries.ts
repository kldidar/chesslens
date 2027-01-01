import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, api } from "./api";
import { fetchReadiness, serviceProblems } from "./health";
import type {
  AnalysisBrief,
  AnalysisReport,
  CoachExplanation,
  CoachStatus,
  CreateShareInput,
  EmailLanguage,
  ExplanationLevel,
  GameDetail,
  GameSummary,
  ImportCommit,
  ImportPreview,
  InsightsLast,
  Paginated,
  PlayerReport,
  Preset,
  ProbeResult,
  PublicShare,
  ShareLink,
  Side,
  User,
  VideoConfig,
  VideoPlanResponse,
  VideoRender,
} from "./types";

export const keys = {
  me: ["me"] as const,
  games: (filters: GameFilters) => ["games", filters] as const,
  game: (id: string) => ["game", id] as const,
  analyses: (gameId: string) => ["analyses", gameId] as const,
  analysis: (id: string) => ["analysis", id] as const,
  report: (id: string) => ["report", id] as const,
  presets: ["presets"] as const,
  probe: (fen: string) => ["probe", fen] as const,
  coachStatus: ["coach-status"] as const,
  explanation: (runId: string, ply: number, level: string) => ["explanation", runId, ply, level] as const,
  runVideos: (runId: string) => ["videos", "run", runId] as const,
  videoLibrary: ["videos", "all"] as const,
  videoPlan: (runId: string, config: VideoConfig) => ["video-plan", runId, config] as const,
  insights: (color: Side | null, last: InsightsLast) => ["insights", { color, last }] as const,
  shares: (gameId: string | null) => ["shares", gameId ?? "all"] as const,
  publicShare: (token: string) => ["public-share", token] as const,
  serviceStatus: ["service-status"] as const,
};

const ACTIVE = new Set(["queued", "running"]);

/* ---------------------------------------------------------------- server status */

/**
 * The server's readiness, checked when the shell opens, every minute, and when the tab regains focus;
 * every 20 seconds while something is wrong, so the banner clears soon after a recovery.
 */
export function useServiceStatus() {
  return useQuery({
    queryKey: keys.serviceStatus,
    queryFn: ({ signal }) => fetchReadiness(signal),
    select: serviceProblems,
    staleTime: 20_000,
    retry: false,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => (query.state.data === null || query.state.data?.status !== "ok" ? 20_000 : 60_000),
  });
}

/* ---------------------------------------------------------------- auth */

export function useMe() {
  return useQuery({
    queryKey: keys.me,
    queryFn: async () => {
      try {
        return await api.get<User>("/api/auth/me/");
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) return null;
        throw err;
      }
    },
    staleTime: 5 * 60_000,
    retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; password: string }) => api.post<User>("/api/auth/login/", body),
    onSuccess: (user) => {
      qc.clear();
      qc.setQueryData(keys.me, user);
    },
  });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; password: string; display_name?: string; language?: EmailLanguage }) =>
      api.post<User>("/api/auth/register/", body),
    onSuccess: (user) => {
      qc.clear();
      qc.setQueryData(keys.me, user);
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<void>("/api/auth/logout/"),
    onSettled: () => {
      qc.clear();
      qc.setQueryData(keys.me, null);
    },
  });
}

/** Change the password. This session stays signed in; the server ends the user's other sessions. */
export function useChangePassword() {
  return useMutation({
    mutationFn: (body: { current_password: string; new_password: string }) =>
      api.post<void>("/api/auth/password/", body),
  });
}

/** Ask for a reset email. The server answers the same way whether or not the address has an account. */
export function useRequestPasswordReset() {
  return useMutation({
    mutationFn: (body: { email: string; language: EmailLanguage }) =>
      api.post<{ status: "accepted" }>("/api/auth/password-reset/", body),
  });
}

/** Set a new password from a reset link. Every existing session ends, this browser's included. */
export function useConfirmPasswordReset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { uid: string; token: string; password: string }) =>
      api.post<void>("/api/auth/password-reset/confirm/", body),
    onSuccess: () => {
      qc.clear();
      qc.setQueryData(keys.me, null);
    },
  });
}

export function useUpdateMe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (
      body: Partial<Pick<User, "display_name" | "player_aliases" | "explanation_level" | "board_theme" | "language">>,
    ) => api.patch<User>("/api/auth/me/", body),
    onSuccess: (user, body) => {
      qc.setQueryData(keys.me, user);
      // New aliases can identify the user's side in already-imported games.
      if (body.player_aliases) {
        void qc.invalidateQueries({ queryKey: ["games"] });
        void qc.invalidateQueries({ queryKey: ["game"] });
        void qc.invalidateQueries({ queryKey: ["insights"] });
      }
    },
  });
}

/* --------------------------------------------------------------- games */

/** What the library shows. Dates are "YYYY-MM-DD"; an empty string means no filter. */
export interface GameFilters {
  q: string;
  result: string;
  from: string;
  to: string;
  page: number;
}

export function useGames(filters: GameFilters, enabled = true) {
  return useQuery({
    queryKey: keys.games(filters),
    enabled,
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ page: String(filters.page) });
      if (filters.q.trim()) params.set("q", filters.q.trim());
      if (filters.result) params.set("result", filters.result);
      if (filters.from) params.set("date_from", filters.from);
      if (filters.to) params.set("date_to", filters.to);
      return api.get<Paginated<GameSummary>>(`/api/games/?${params}`, signal);
    },
    placeholderData: keepPreviousData,
    // Keep list badges live while any analysis is in flight.
    refetchInterval: (query) =>
      query.state.data?.results.some((g) => g.latest_analysis && ACTIVE.has(g.latest_analysis.status)) ? 3000 : false,
  });
}

export function useGame(id: string) {
  return useQuery({
    queryKey: keys.game(id),
    queryFn: ({ signal }) => api.get<GameDetail>(`/api/games/${id}/`, signal),
    staleTime: 60_000,
  });
}

/** Which side the user played in a game; analytics only count games where this is known. */
export function useSetGameSide(gameId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (side: Side | null) => api.patch<GameDetail>(`/api/games/${gameId}/`, { user_color: side }),
    onSuccess: (game) => {
      qc.setQueryData(keys.game(gameId), game);
      void qc.invalidateQueries({ queryKey: ["games"] });
      void qc.invalidateQueries({ queryKey: ["insights"] });
    },
  });
}

/** Gives a game the owner's own name ("" takes it away). */
export function useRenameGame() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => api.patch<GameDetail>(`/api/games/${id}/`, { title }),
    onSuccess: (game) => {
      qc.setQueryData(keys.game(game.id), game);
      return qc.invalidateQueries({ queryKey: ["games"] });
    },
  });
}

export function useDeleteGame() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/games/${id}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["games"] }),
  });
}

/* -------------------------------------------------------------- import */

export function usePreviewImport() {
  return useMutation({
    mutationFn: (input: { text: string } | { file: File }) => {
      if ("file" in input) {
        const form = new FormData();
        form.append("file", input.file);
        return api.post<ImportPreview>("/api/imports/preview/", form);
      }
      return api.post<ImportPreview>("/api/imports/preview/", { pgn: input.text });
    },
  });
}

export function useCommitImport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ importId, indices }: { importId: string; indices: number[] }) =>
      api.post<ImportCommit>(`/api/imports/${importId}/commit/`, { indices }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["games"] }),
  });
}

/* ------------------------------------------------------------ analysis */

export function usePresets() {
  return useQuery({
    queryKey: keys.presets,
    queryFn: () => api.get<Preset[]>("/api/analysis/presets/"),
    staleTime: Infinity,
  });
}

export function useGameAnalyses(gameId: string) {
  return useQuery({
    queryKey: keys.analyses(gameId),
    queryFn: ({ signal }) => api.getAll<AnalysisBrief>(`/api/games/${gameId}/analyses/`, signal),
  });
}

/** Polls an analysis run while it is queued/running; stops as soon as it is final. */
export function useAnalysis(runId: string | null) {
  return useQuery({
    queryKey: keys.analysis(runId ?? "none"),
    queryFn: ({ signal }) => api.get<AnalysisBrief>(`/api/analyses/${runId}/`, signal),
    enabled: runId !== null,
    refetchInterval: (query) => (query.state.data && ACTIVE.has(query.state.data.status) ? 1000 : false),
  });
}

export function useReport(runId: string | null, ready: boolean) {
  return useQuery({
    queryKey: keys.report(runId ?? "none"),
    queryFn: ({ signal }) => api.get<AnalysisReport>(`/api/analyses/${runId}/report/`, signal),
    enabled: runId !== null && ready,
    staleTime: Infinity,
  });
}

export function useStartAnalysis(gameId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { preset: string; force?: boolean }) =>
      api.post<AnalysisBrief>(`/api/games/${gameId}/analyses/`, body),
    onSuccess: (run) => {
      qc.setQueryData(keys.analysis(run.id), run);
      void qc.invalidateQueries({ queryKey: keys.analyses(gameId) });
      void qc.invalidateQueries({ queryKey: ["games"] });
    },
  });
}

export function useCancelAnalysis() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (runId: string) => api.post<AnalysisBrief>(`/api/analyses/${runId}/cancel/`),
    onSuccess: (run) => {
      qc.setQueryData(keys.analysis(run.id), run);
      void qc.invalidateQueries({ queryKey: keys.analyses(run.game_id) });
    },
  });
}

/** Engine evaluation of an arbitrary position (exploration mode). Polls while the worker computes it. */
export function useProbe(fen: string | null) {
  return useQuery({
    queryKey: keys.probe(fen ?? ""),
    queryFn: ({ signal }) =>
      api.get<ProbeResult>(`/api/engine/evaluate/?${new URLSearchParams({ fen: fen ?? "" })}`, signal),
    enabled: fen !== null,
    staleTime: Infinity,
    refetchInterval: (query) => (query.state.data?.status === "pending" ? 700 : false),
    retry: (count, err) => !(err instanceof ApiError && err.status < 500 && err.status !== 429) && count < 2,
  });
}

// --- AI coach -------------------------------------------------------------------------------------
export function useCoachStatus() {
  return useQuery({
    queryKey: keys.coachStatus,
    queryFn: ({ signal }) => api.get<CoachStatus>("/api/coach/status/", signal),
    staleTime: 5 * 60_000,
  });
}

/** Existing explanation for a move (null when none has been generated). Polls while it is being written. */
export function useExplanation(runId: string, ply: number, level: ExplanationLevel) {
  return useQuery({
    queryKey: keys.explanation(runId, ply, level),
    queryFn: async ({ signal }) => {
      try {
        return await api.get<CoachExplanation>(
          `/api/analyses/${runId}/moves/${ply}/explanation/?${new URLSearchParams({ level })}`,
          signal,
        );
      } catch (err) {
        if (err instanceof ApiError && err.code === "not_generated") return null;
        throw err;
      }
    },
    refetchInterval: (query) => (query.state.data && ACTIVE.has(query.state.data.status) ? 1500 : false),
  });
}

export function useRequestExplanation(runId: string, ply: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { level: ExplanationLevel; force?: boolean }) =>
      api.post<CoachExplanation>(`/api/analyses/${runId}/moves/${ply}/explanation/`, body),
    onSuccess: (explanation) => {
      qc.setQueryData(keys.explanation(runId, ply, explanation.level), explanation);
    },
  });
}

// --- Video generator ------------------------------------------------------------------------------
const anyActive = (videos: VideoRender[] | undefined) => Boolean(videos?.some((v) => ACTIVE.has(v.status)));

/** Renders of one analysis run. Polls every second while one is queued or rendering (real progress). */
export function useRunVideos(runId: string | null) {
  return useQuery({
    queryKey: keys.runVideos(runId ?? "none"),
    queryFn: ({ signal }) => api.getAll<VideoRender>(`/api/analyses/${runId}/videos/`, signal),
    enabled: runId !== null,
    refetchInterval: (query) => (anyActive(query.state.data) ? 1000 : false),
  });
}

export function useVideoLibrary() {
  return useQuery({
    queryKey: keys.videoLibrary,
    queryFn: ({ signal }) => api.getAll<VideoRender>("/api/videos/", signal),
    refetchInterval: (query) => (anyActive(query.state.data) ? 1500 : false),
  });
}

/** Dry-run plan for a config (duration, featured moments). Side-effect free on the server. */
export function useVideoPlan(runId: string | null, config: VideoConfig) {
  return useQuery({
    queryKey: keys.videoPlan(runId ?? "none", config),
    queryFn: () => api.post<VideoPlanResponse>(`/api/analyses/${runId}/videos/plan/`, config),
    enabled: runId !== null,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
  });
}

function invalidateVideos(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ["videos"] });
}

export function useStartVideo(runId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (config: VideoConfig) => api.post<VideoRender>(`/api/analyses/${runId}/videos/`, config),
    onSuccess: () => invalidateVideos(qc),
  });
}

export function useCancelVideo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<VideoRender>(`/api/videos/${id}/cancel/`),
    onSuccess: () => invalidateVideos(qc),
  });
}

export function useDeleteVideo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/videos/${id}/`),
    onSuccess: () => invalidateVideos(qc),
  });
}

/* ----------------------------------------------------------- analytics */

export function useInsights(color: Side | null, last: InsightsLast) {
  return useQuery({
    queryKey: keys.insights(color, last),
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ last });
      if (color) params.set("color", color);
      return api.get<PlayerReport>(`/api/analytics/report/?${params}`, signal);
    },
    placeholderData: keepPreviousData,
  });
}

/* ------------------------------------------------------------- sharing */

/** The signed-in user's public links, for one game or all of them. */
export function useShares(gameId: string | null) {
  return useQuery({
    queryKey: keys.shares(gameId),
    queryFn: ({ signal }) => api.getAll<ShareLink>(`/api/shares/${gameId ? `?game=${gameId}` : ""}`, signal),
  });
}

export function useCreateShare() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateShareInput) => api.post<ShareLink>("/api/shares/", input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["shares"] }),
  });
}

export function useRevokeShare() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/shares/${id}/`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["shares"] }),
  });
}

/** Anonymous, read-only data behind a public link. A 404 (unknown, expired or revoked) is final. */
export function usePublicShare(token: string) {
  return useQuery({
    queryKey: keys.publicShare(token),
    queryFn: ({ signal }) => api.get<PublicShare>(`/api/public/shares/${encodeURIComponent(token)}/`, signal),
    retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
    staleTime: Infinity,
  });
}
