# ADR-0022 — Stockfish runtime: distribution packages, a supported range, and a runner that checks what it starts

**Status:** accepted · 2027-01-02 (roadmap Day 18, which calls it ADR-003). It applies to
`apps/chess_analysis/engine.py`, the Docker image and CI. It builds on [ADR-0001](0001-platform-stack.md),
[ADR-0007](0007-local-runtime-without-docker.md) and [ADR-0008](0008-licensing-and-distribution.md), and answers risk
R-04.

## Context
ChessLens runs Stockfish as a separate process over UCI, through python-chess. Development had 17.1, CI 16 and the
Docker image 15.1, each being what its distribution happened to ship. Probing the runner with broken engines showed:

* An engine that stopped answering was never killed. `close()` asked it to quit, gave up, and left the process running.
* `ENGINE_THREADS=0` or a hash size the engine refuses made it run with its own defaults; only a log line said so.
* Any program that could be executed counted as a working engine for the readiness check.
* A missing file, a file without permission and a silent program gave the same message.

## Decision
1. **Distribution packages, not binaries of our own.** Ubuntu and Debian build Stockfish from source for each
   architecture, publish the source of every version (which the GPL asks for when the image is distributed, LR-3), and
   sign their packages. No engine binary is in the repository, and `.gitignore` keeps one out.

   | Where | Package | Engine |
   |---|---|---|
   | Docker image (what users run) | Debian 13 `stockfish`, held to `17-1*` in `backend/Dockerfile` | 17.1 |
   | Development without Docker | Ubuntu 26.04 `stockfish` 17-1build1, through `scripts/bootstrap-runtime.sh` | 17.1 |
   | CI test suite | Ubuntu 24.04 `stockfish` | 16 |

   The image moved from Debian 12 to Debian 13 for this. Development and the image now run the same version.
2. **Stockfish 16 or later is supported**, and development builds (`Stockfish dev-…`). 16 is the oldest version the
   test suite runs against, so the lower bound is tested and not assumed. Tests assert outcomes, not centipawns.
3. **The version is recorded with every result.** `AnalysisRun.engine_name` and the key of the evaluation cache hold
   the name the engine reports, so results of different versions are never mixed.
4. **The runner uses an engine only after checking it**: the file can be run, it answers as UCI within
   `ENGINE_STARTUP_TIMEOUT`, it is Stockfish in a supported version, and it takes the configured threads and hash.
   `EngineUnavailableError.reason` names what failed (`not_found`, `not_executable`, `not_responding`, `crashed`,
   `not_stockfish`, `too_old`, `bad_setting`) and the log gives the detail. Users see one message without paths.
5. **Stopping ends the process.** The engine gets two seconds to quit, then it is killed and collected. After a failed
   search it is killed at once, and replaced once.
6. **Two ways to ask whether the engine works.** `manage.py check_engine` starts it, has it solve a mate in one and
   prints the version and resources, or says what is wrong; `scripts/setup.sh` and the image's smoke test use it. The
   public readiness endpoint starts the engine too, but keeps the answer while the file stays the same: an hour when it
   works, a minute when it does not. A request can therefore not be used to start processes.
7. **Engine tests are not skipped in CI.** Without an engine they are skipped on a developer's machine; in CI the run
   fails.

## Platforms
Linux on x86-64 and arm64 through the packages above; macOS with Homebrew's Stockfish for development. On Windows,
ChessLens is developed in WSL.

## Rejected alternatives
* **The project's own release binaries.** They are built per instruction set (`avx2`, `bmi2`, …), so the right one
  depends on the host's processor, there is none for Linux on arm64, and the 17.1 release gives no checksums to verify.
  They are faster than a distribution's portable build; `STOCKFISH_PATH` lets an operator use one.
* **Building from source in the image.** It gives the newest version, at the cost of a compiler stage, a download of the
  evaluation network from a second server and minutes of build time.
* **The same version in CI.** Ubuntu 24.04 has no 17.1 package. Installing another distribution's would work around the
  package manager, and testing the lower bound has a use of its own.

## Consequences
* Analyses made in Docker before this change came from 15.1. They stay as they are, with that name; a new analysis is
  made with 17.1 and does not reuse the old cache.
* A change of engine version is now a visible edit in the Dockerfile. When Debian replaces the package by another
  version, the build fails until someone decides.
* The results on the shipped version are checked on developers' machines and by the image's smoke test, not by CI's test
  suite. Day 26 (regression suite) decides whether that is enough.
* Orphaned engines after a worker is killed, and limits across workers, are Day 19.
