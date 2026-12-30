import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { createFormatters } from "../../i18n/format";
import { createTranslator } from "../../i18n/translate";
import { formatDuration } from "../../lib/format";
import type { VideoRender } from "../../lib/types";
import { RenderCard } from "./RenderCard";

function video(overrides: Partial<VideoRender> = {}): VideoRender {
  return {
    id: "v1",
    run_id: "r1",
    game_id: "g1",
    status: "running",
    stage: "rendering",
    progress: { frames_done: 300, frames_total: 1200, percent: 25 },
    config: {
      aspect: "square",
      title: "Opera recap",
      theme: "walnut",
      speed: "fast",
      orientation: "auto",
      moments: null,
      max_moments: 4,
      target_duration: 90,
      explanations: true,
      best_line: true,
      level: "intermediate",
    },
    plan: { moments: [30] },
    width: 1080,
    height: 1080,
    fps: 30,
    duration_seconds: 43.5,
    file_size: null,
    error: null,
    created_at: "2026-12-16T07:00:00Z",
    finished_at: null,
    expires_at: null,
    expired: false,
    file_url: null,
    download_url: null,
    ...overrides,
  };
}

function setup(v: VideoRender) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <RenderCard video={v} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("RenderCard", () => {
  it("shows real frame progress while rendering and offers cancel, not download", () => {
    setup(video());
    expect(screen.getByRole("progressbar", { name: /Rendering Opera recap/ })).toHaveAttribute("aria-valuenow", "25");
    expect(screen.getByText("300 / 1,200 frames")).toBeInTheDocument();
    expect(screen.getByText("Rendering frames")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Download MP4/ })).not.toBeInTheDocument();
  });

  it("offers an inline player and a download link once completed", () => {
    const { container } = setup(
      video({
        status: "completed",
        stage: "done",
        progress: { frames_done: 1200, frames_total: 1200, percent: 100 },
        file_size: 1_758_604,
        file_url: "/api/videos/v1/file/",
        download_url: "/api/videos/v1/file/?download=1",
        expires_at: "2027-01-15T07:00:00Z",
      }),
    );
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(container.querySelector("video")).toHaveAttribute("src", "/api/videos/v1/file/");
    const link = screen.getByRole("link", { name: /Download MP4/ });
    expect(link).toHaveAttribute("href", "/api/videos/v1/file/?download=1");
    expect(link).toHaveTextContent("1.7 MB");
    expect(screen.getByText(/Private to you/)).toBeInTheDocument();
  });

  it("explains failures and expiry without offering a broken download", () => {
    setup(video({ status: "failed", error: { code: "encoder_failed", message: "Server wording, not shown." } }));
    expect(screen.getByRole("alert")).toHaveTextContent("The video could not be encoded.");
    expect(screen.queryByRole("link", { name: /Download/ })).not.toBeInTheDocument();
  });

  it("formats durations and sizes", () => {
    expect(formatDuration(43.53)).toBe("0:43");
    expect(formatDuration(125)).toBe("2:05");
    const fmt = createFormatters("en", ["en-GB"], createTranslator("en").t);
    expect(fmt.bytes(2048)).toBe("2 KB");
    expect(fmt.bytes(1_758_604)).toBe("1.7 MB");
  });
});
