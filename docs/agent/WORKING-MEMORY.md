# Working memory (short-term)

> Scratch state for the *current* phase of work. Rewrite freely. "Where we are right now."
> Earlier phases: `git log -p docs/agent/WORKING-MEMORY.md`.

## 2026-12-27 — The rebuild 「提灯问案」 can be played, on `main` since 14:00

**Goal:** a premium detective game for iPad and Android tablets and phones: installable web app, single player first, up to
four together, a tutorial and three full cases, classic mode on the same cases. Read `docs/design/GDD.md` (rules),
`VISUAL.md` (look), `ENGINEERING.md` (conventions), then `ARCHITECTURE.md` for what exists.

| Part (2026-12-27, 20:00) | State |
|---|---|
| Code, screens of both modes, texts of all four cases, pictures (272), sound (64 files) | done. The last review of all pictures by two other models is worked in |
| Voice-over (464 lines, 79 minutes) | done for all four cases, with two rounds of repairs. What is left stands in KI-128 |
| Whole games by the robot (`scripts/e2e/matrix.mjs`) | all 16 to their end with 0 problems, in Chrome and WebKit, both modes |
| `flow`, `device`, `news`, `cast`, `board` in `scripts/e2e/` | passed on the last build |

**Nothing is in flight.** What is left undone on purpose stands in KNOWN-ISSUES (KI-122 … KI-128), what nobody could prove
here in KI-101 … KI-105. Next: whatever turns up on real devices, then BACKLOG.

**Rules that are easy to forget**
- Claude does not open `content/**`, `data/cases/**`, `data/scenarios/**`, `.agy-runs/**` (see DECISIONS). Screens are
  developed and photographed with the development case (`scripts/dev/seed.ts`, also `classic-<phase>`) and, for real sizes,
  with the wordless copies of the real cases (`MM_WORDLESS=1`, `scripts/dev/tour.ts`).
- `.agy-runs/` and `.asset-runs/` are local work folders, git-ignored.
- The owner's word of 27 December: commit at every finished stage, then push the branch and move `main` forward to it, without
  asking. The repository is public and stays so, with all solutions in it. Code and documents, scripts and case data, pictures
  and sound in separate commits, so that one of them can be left out later. Only the host of the session commits. `main` is
  what people download, so only what has passed its checks goes there.

**Before release**
- Check the name 「提灯问案」 once more.
- Real devices: the checklist at the end of `docs/design/CLIENT-API.md`, sound on the iPad first (KI-101, KI-102).
- `docker compose up -d --build` on a machine that has Docker.
