# Changelog

Meaningful product changes, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
No version has been released or tagged yet.

## [Unreleased]

### Documentation
- Day 01: the baseline audit and test report (`docs/audits/`); the 54-day roadmap adopted as
  `IMPLEMENTATION_PLAN.md`; `DAY_LOG.md` and this changelog started. No product behaviour changed.

## Baseline before the roadmap (2026-12-14 → 2026-12-20)

Reconstructed from git history (commits `85075a1` to `1750421`, PRs #1–#4) so the changelog starts from
what actually exists.

### Added
- PGN import: paste or upload, multi-game preview, select, then commit. Size, game and ply limits.
- Asynchronous Stockfish analysis on Celery:
  - White-relative evaluations with separate mate scores;
  - move classification and tactical motifs;
  - real progress, cancellation and a global position cache.
- Analysis workspace:
  - board, eval bar, synced evaluation graph, move list and engine lines;
  - key moments and a moment panel;
  - keyboard navigation, autoplay, and exploration with live engine probes.
- AI coach at three levels:
  - engine-grounded context and a structured schema;
  - a validator that checks every move, line and number against the engine output;
  - a deterministic fallback when there is no key or validation fails;
  - Anthropic and OpenAI-compatible providers (keys from the environment only).
- MP4 video generator:
  - a deterministic scene planner and a Pillow frame renderer;
  - FFmpeg libx264 in 16:9, 9:16 and 1:1;
  - real frame progress, cancellation and private downloads with Range support.
- Insights (player analytics): observations, patterns and trends with explicit statistical gates
  (PR #3).
- Public sharing: explicit, revocable, read-only links with optional name hiding, expiry and a video
  (PR #4).
- Operations: an environment guide (`docs/environment.md`), a Docker Compose stack, and CI that builds and
  smoke-tests the image (PR #2).

### Fixed
- CI: service images are pulled from the ECR Public mirror (PR #1). Coach tests no longer depend on which
  moves a given Stockfish version prefers.
