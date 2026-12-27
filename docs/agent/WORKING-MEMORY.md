# Working memory (short-term)

> Scratch state for the *current* phase of work. Rewrite freely. "Where we are right now."
> Earlier phases: `git log -p docs/agent/WORKING-MEMORY.md`.

## 2026-12-26 — The rebuild 「提灯问案」 is in progress, on the local branch `feat/tideng-wenan`

**Goal:** a premium detective game for iPad and Android tablets and phones: installable web app, single player first, up to
four together, a tutorial and three full cases, classic mode on the same cases. Read `docs/design/GDD.md` (rules),
`VISUAL.md` (look), `ENGINEERING.md` (conventions), then `ARCHITECTURE.md` for what exists.

| Part (2026-12-27, 10:40) | State |
|---|---|
| Engine, validator, solver, server, model layer, client data, component kit | done |
| Screens of detective mode and classic mode | done; the last owners put right what nine reviewers found, only what is serious |
| Texts of all four cases, both modes (agy only) | **final** since 10:05, `build.ts` reports 0 errors and 0 warnings; whoever changes one runs `node scripts/assets/fonts.mjs` afterwards |
| Pictures | **final**: 272, all objects placed |
| Sound | final: 66 files |
| Voice-over | being recorded on the graphics card in WSL (`.agy-runs/say-all.sh`, `say-p.sh`), one case after another; the game plays what is there and is complete without it |

**Then:** one production build, `scripts/e2e/matrix.mjs` (whole games in both engines at tablet and phone sizes), the other
scripts of `scripts/e2e/`, one last look by agy and codex, `npm run build` and `npm run play` on Windows, clean-up.
What is left undone on purpose stands in KNOWN-ISSUES (KI-121 … KI-126).

**Rules that are easy to forget**
- Claude does not open `content/**`, `data/cases/**`, `data/scenarios/**`, `.agy-runs/**` (see DECISIONS). Screens are
  developed and photographed with the development case (`scripts/dev/seed.ts`, also `classic-<phase>`) and, for real sizes,
  with the wordless copies of the real cases (`MM_WORDLESS=1`, `scripts/dev/tour.ts`).
- `.agy-runs/` and `.asset-runs/` are local work folders, git-ignored.
- Commit on `feat/tideng-wenan` at every finished stage, without asking (the owner's word of 27 December): code and documents,
  scripts and case data, pictures and sound in separate commits, so that one of them can be left out later. Only the host of
  the session commits. No push, no merge into `main`, no pull request without the owner: the repository contains all solutions.

**Before release**
- Check the name 「提灯问案」 once more.
- Reduce the `.next-wN` entries in `tsconfig.json` to one.
- Real devices: the checklist at the end of `docs/design/CLIENT-API.md`, sound on the iPad first (KI-101, KI-102).
- `docker compose up -d --build` on a machine that has Docker.
