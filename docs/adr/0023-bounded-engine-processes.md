# ADR-0023 — Bounded engine processes: slots, limits, and no engine without its worker

**Status:** accepted · 2027-01-02 (roadmap Day 19). It applies to `apps/chess_analysis/engine.py`, `engine_launcher.py`,
the analysis workers in Compose and `scripts/dev.sh`. It builds on [ADR-0001](0001-platform-stack.md) and
[ADR-0022](0022-stockfish-runtime.md), and closes risk R-12.

## Context
Analysis already ran outside HTTP requests, in Celery's `analysis` queue, with one engine per worker process. So the
number of engines was the number of worker processes, which nothing limited: a worker started without `-c` runs one per
processor core. Measured with real workers and Stockfish 17.1:

| Situation | Before |
|---|---|
| A worker process is killed | a healthy engine leaves, because its input closes; a frozen one stays (F-19-1) |
| A task's time limit interrupts a search | the engine goes on using a whole core until the search ends (F-19-2) |
| A process uses the engine and does not stop it | the process never exits (R-12) |
| The hash is set too high | the engine takes the memory; only Docker's limit on the whole worker stops it |

## Decision
1. **One number, `ENGINE_MAX_PROCESSES`** (2 by default). It is the size of an analysis worker, which is started without
   `-c`, and the limit for the engines themselves.
2. **An engine holds a slot.** A slot is a file in `var/engine-slots` with an exclusive `flock`. The engine inherits the
   open file, so the kernel frees the slot when that process ends, for whatever reason, and not before. Several workers,
   or a wrong `-c`, therefore cannot start more engines. Without a free slot a start waits up to `ENGINE_STARTUP_TIMEOUT`,
   because a restarting worker's old engine may just be leaving; then it is refused with the reason `too_many`.
3. **The engine is bound to its worker.** `engine_launcher.py` runs in the new process, asks Linux to kill it when the
   worker thread that started it ends (`PR_SET_PDEATHSIG`), sets the memory limit and becomes the engine.
4. **Memory:** the address space is limited to 512 MB, plus 128 MB per thread, plus the hash. **Processor:**
   `ENGINE_THREADS` per engine. **Time:** the cap per position, the wait for an engine that does not answer, and the
   task's own limits. Whatever interrupts a search ends its engine; the next search starts a new one (0.3 s).
5. **A process that forgets the engine still exits**: a daemon thread waits for the main thread to end and stops it.
6. **The short checks take no slot.** The readiness check and `check_engine` must work while every engine is busy. Each
   web process runs at most one, for under a second, and keeps the answer (ADR-0022).
7. **Development has a worker of its own for analysis**, as Docker has, so long analyses do not hold up AI explanations.

## Rejected alternatives
* **Counting engines in Redis.** A killed worker would leave its count behind, which then needs expiry times and repair.
  The kernel already knows which processes exist.
* **`preexec_fn`** for the calls in point 3: Python runs it between `fork` and `exec`, which is not safe in a process with
  threads, and python-chess starts the engine from a thread.
* **`setpriv` and `prlimit`** from util-linux do the same as the launcher, but leave a gap when the worker dies before they
  act, and are two more programs that an installation must have.
* **A container per engine.** Stronger isolation, for an engine that reads no user files and gets only validated positions.

## Consequences
* On macOS (development only) there is no memory limit and no kernel binding. Slots, time limits and the normal stop work.
* The limit is per machine, or per container: workers on two hosts each have their own.
* Starting an engine takes about 20 ms longer.
* A worker killed on its own, leaving its processes, lets them finish the task they have, with its engine.
* A task whose worker process is lost is delivered again without a count of attempts. Day 24 (job orchestration) limits it.
