# ADR-0005 — LLM provider abstraction, validation and fallback

**Status:** accepted · 2026-12-14

## Context
LLMs are fluent but routinely hallucinate chess moves. The app must work without any API key, and
must not be tied to one vendor. A Claude Code subscription does not grant a runtime API key; the
deployed app needs its own credentials.

## Decision
* `LLMProvider` protocol with implementations: `AnthropicProvider` (Messages API, official SDK),
  `OpenAICompatibleProvider` (any `/v1/chat/completions` endpoint via httpx), and none.
  Selected by `AI_PROVIDER` env; keys only from environment.
* The model never computes chess. It receives a fully pre-computed context (FEN, SAN moves, engine
  evals, PVs in SAN, material, detected motifs with confidence) and must return JSON matching a
  Pydantic schema.
* `ExplanationValidator` checks the output against python-chess and the engine data. One corrective
  retry with the validation errors; then fall back to `DeterministicExplainer`.
* Every stored explanation records `source` (`llm_validated` | `deterministic`), provider, model,
  prompt version and validation errors, so the UI can label it honestly.
