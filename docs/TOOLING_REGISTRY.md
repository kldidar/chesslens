# Tooling registry

Claude Code plugins used to develop ChessLens. They are development tools: nothing here ships in the product,
and the product's own dependencies are in [licensing.md](licensing.md). When to use which is in
[TOOLING_USAGE_POLICY.md](TOOLING_USAGE_POLICY.md); what was left out is in
[DEFERRED_TOOLING.md](DEFERRED_TOOLING.md).

_Last checked: 2027-01-02, Claude Code 2.1.357, Node 22.22.1, WSL2 Ubuntu 26.04.1._

## Installed for this repository

Every plugin is enabled with **local scope**, in `.claude/settings.local.json` (git-ignored, this checkout
only). Claude Code keeps the downloaded files of every plugin in its shared cache under `~/.claude/plugins/`;
the scope decides where a plugin is switched on.

| Plugin | Version (commit) | Repository | Licence | Runs code by itself? |
|---|---|---|---|---|
| `superpowers@claude-plugins-official` | 7.0.2 (`22f0b463e7a5`) | github.com/obra/superpowers | MIT | One `SessionStart` hook that loads its introduction |
| `mattpocock-skills@claude-plugins-official` | 1.3.1 (`49dd158d1076`) | github.com/mattpocock/skills | MIT | No hooks, no MCP server |
| `security-guidance@claude-plugins-official` | 2.0.27 (`c9308d8f85c0`) | github.com/anthropics/claude-plugins-official | Apache-2.0 | Hooks, see below |
| `ui-ux-pro-max@ui-ux-pro-max-skill` | 2.15.0 (`4f2dbb67e649`) | github.com/nextlevelbuilder/ui-ux-pro-max-skill | MIT | No hooks; Python scripts that run only when a skill calls them |
| `emil@emilkowalski` | 2.1.1 (`f5ea3bc73409`) | github.com/emilkowalski/skills | MIT | No hooks, no scripts |

Superpowers and UI UX Pro Max were already installed for the user account (the second one switched off there).
Those entries were left as they were. The `emilkowalski` marketplace is declared in the local settings too.

### What `security-guidance` does
* After an edit: compares the change with patterns of known dangerous code, on this machine.
* At the end of a turn and on `git commit` or `git push`: **sends the diff and related files to the Claude API**
  with the account Claude Code is signed in with. This counts against the subscription's usage limits.
* On a commit: looks for live keys, on this machine. `.env*` and private keys are left out of what is sent.
* At the start of a session: installs the Claude Agent SDK with `pip` into its own folder under
  `~/.claude/plugins/data/` (about 450 MB). The project's environments are not touched.
* `ENABLE_STOP_REVIEW=0` and `ENABLE_COMMIT_REVIEW=0` switch the reviews off; `SECURITY_GUIDANCE_DISABLE=1`
  switches off everything.

Project rules for its reviews are in `.claude/claude-security-guidance.md`.

## HyperFrames

**Not installed yet.** The official plugin (`hyperframes@claude-plugins-official`, pinned by the marketplace to
`8d2b6e7bdc1c`) downloads the whole HyperFrames repository, and GitHub cut the connection from this machine on every
attempt on 2027-01-02. Its repository listing shows no hooks and no MCP server. To finish:
`claude plugin install hyperframes@claude-plugins-official --scope local`.

| Requirement | Here |
|---|---|
| Node.js 22.19 or later | 22.22.1, met |
| FFmpeg on `PATH` | Missing. ChessLens uses the binary inside `imageio-ffmpeg`, which is not on `PATH` |
| Headless Chrome | Playwright's Chromium is present and needs `LD_LIBRARY_PATH` (see CLAUDE.md) |
| Licence | Apache-2.0, no fee per render. Cloud rendering and HeyGen's services are optional and are not used |

**Not part of the product.** ChessLens renders with Pillow and FFmpeg (ADR-0004), and the replay is a live React
board. HyperFrames is a candidate for presentation videos and one more option to measure on Day 43, which
chooses the rendering technology on evidence. Its npm packages are not installed in the project.

## Browser automation

`@playwright/test` 1.66 is already a development dependency of `frontend/`, with its Chromium installed, and the
E2E specs in `frontend/e2e/` run on it. It is reused, also for screenshots. The Playwright MCP server is not
installed: it would add nothing the test runner cannot do here, and its official plugin starts
`@playwright/mcp@latest`, which is not pinned.

## How they were checked
* **Source:** repository, publisher, licence, hooks, MCP servers and scripts read before installing; the
  `security-guidance` README read in full. Third-party skills were not audited line by line.
* **Installation:** `claude plugin list` shows each one with local scope. `~/.claude/settings.json` is
  byte-identical to the copy taken before. No MCP server was added; the provider, model and keys were not
  touched.
* **Not checked yet:** plugins load when a session starts, so the hooks of `security-guidance` and the new
  skills have not run so far.

## Updating
`claude plugin update <plugin> --scope local`, then write the new version and commit here. Read the changes
first when a plugin has hooks.
