# Tooling usage policy

Which development tool to use for what. The tools are listed in [TOOLING_REGISTRY.md](TOOLING_REGISTRY.md).

## Order of authority
1. The owner's request.
2. `CLAUDE.md`, the roadmap and the ADRs.
3. A skill's own instructions.

A skill that wants another commit format, folder, issue tracker, design language or approval step gives way to
the project's rules. That includes skills that ask for frequent or per-step commits: a roadmap day has one or two
commits, three at most (`docs/development.md`). Skills are not run on every task: use one when it changes how the work is done.

## One tool per job
Several plugins cover the same ground. This is the one to use:

| Job | Use | Not |
|---|---|---|
| Writing code test-first | `superpowers:test-driven-development` | `mattpocock-skills:tdd` |
| Finding the cause of a bug | `superpowers:systematic-debugging` | `mattpocock-skills:diagnosing-bugs` |
| Before saying something works | `superpowers:verification-before-completion` | — |
| Clarifying a vague requirement | `mattpocock-skills:grilling` | `superpowers:brainstorming`, when the roadmap already sets the scope |
| A specification, or splitting it into tasks | `to-spec`, `to-tickets` (Matt Pocock; the owner starts them) | `superpowers:writing-plans` |
| Naming and modelling the domain | `mattpocock-skills:domain-modeling` | — |
| Module boundaries and structure | `mattpocock-skills:codebase-design`, `improve-codebase-architecture` | — |
| Reviewing a diff | `mattpocock-skills:code-review` | a second review of the same diff |
| Security of a diff | `security-guidance`, by itself | — |
| UX rules, accessibility, chart choice | `ui-ux-pro-max` as a reference | its palettes, fonts and styles |
| Motion: whether, how long, which easing | `emil:emil-design-eng`, `emil:improve-animations` | — |
| Stress-testing a component with bad data | `emil:break-ui` | — |
| Presentation videos | HyperFrames, once installed | the product's renderer (ADR-0004) |
| Browser checks | `frontend/e2e/` with Playwright | a separate MCP server |

Specifications go to `docs/`, decisions to `docs/adr/`, and tasks stay in `IMPLEMENTATION_PLAN.md`. Do not run
`setup-matt-pocock-skills`: it would set up a second task tracker.

## Design
The visual language is decided: `PRODUCT.md`, `docs/design/DESIGN_DIRECTION.md`, `DESIGN_SYSTEM.md` and
`tokens.json`. Design skills advise inside it. They do not add colours, fonts, shadows or a component library, and
nothing copies another product's branding. Motion follows `INTERACTION_SPEC.md` §10: nothing moves during analysis
except what the person moved.

## Security
An automated review that finds nothing does not show that the code is safe. Access control is shown by
`tests/test_access_control.py`, dependencies by the audit gates, and the security review is Day 51.

## Adding a tool
Check the repository, publisher, licence, hooks, network access and telemetry, install it with local scope, and
record it in the registry. Anything that needs payment, an account or a change of the model provider is the
owner's decision.
