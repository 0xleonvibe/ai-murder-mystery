# Working memory (short-term)

> Scratch state for the *current* phase of work. Rewrite freely. "Where we are right now."
> Earlier phases: `git log -p docs/agent/WORKING-MEMORY.md`.

## 2026-12-26 — The rebuild 「提灯问案」 is in progress, on the local branch `feat/tideng-wenan`

**Goal:** a premium detective game for iPad and Android tablets and phones: installable web app, single player first, up to
four together, a tutorial and three full cases, classic mode on the same cases. Read `docs/design/GDD.md` (rules),
`VISUAL.md` (look), `ENGINEERING.md` (conventions), then `ARCHITECTURE.md` for what exists.

| Part (2026-12-27, 08:00) | State |
|---|---|
| Contract, engine, validator, solver, server, model layer, client data (`lib/client/`) | done |
| Component kit, things that both modes share (`components/shared/`) | done, `KIT.md` is current |
| Screens of detective mode and classic mode | done; eight of nine reviewers have reported (touch is still at work), twelve owners repair what they find, each in their own folders. Three of them cut across the screens: `table` has the whole of classic mode, `party` whatever concerns several people in one room, `type` the typeface (a small cut of it for the interface and for each case) |
| A robot that plays whole cases by touch (`scripts/e2e/play.mjs`) | has played all four cases; what it found is repaired |
| Next.js 16.5.3 (was 16.1.6) | done, `npm audit` reports nothing. `api.mjs`, `flow.mjs` and `device.mjs` pass, also the parts `sound` and `loops` in WebKit on Linux, and so do all steps of the `Dockerfile` in WSL |
| Sound | 66 files, listened to and accepted |
| Voice-over | the interface plays it. The recordings follow the final text of each case and need 12 GB of memory that Windows can still promise, so they wait for the reviewers and servers to be gone, or for the owner to restart the Lenovo service (see PITFALLS) |
| Scripts (agy only) | the third draft is in all four cases and has passed its last audit (two auditors, all solvable, 0 errors, 0 warnings). Now each case is read on its real screens by agy and codex, and the lead writer corrects what words and pictures say differently (`.agy-runs/tour-review.sh`, `tour-fix.sh`): one case after the other; the tutorial is final. Classic mode has been read too (two whole games of each case, `.agy-runs/classic-review.sh`): without a model the stand-ins ran out of words and all sounded the same, so each case now gets a part of its own for that mode (`CaseFile.classic`, `docs/design/SCRIPT-BRIEF.md` section 10, `.agy-runs/classic-part.sh`), which `table` builds in. After that the text is final |
| Pictures | the real cases are painted, checked and corrected; lights and pencil rings stand on what they are about. The four boards and the brass seal are painted too (`scripts/assets/build-brand.mjs`) |

agy's quota is shared by all its models. When it is used up, `.agy-runs/quiet-run.sh` sleeps until it is back.

**Then, in this order:** repairs and a second look by five verifiers → a production build, the robots, all checks → real cases
on screen, reviewed by agy and codex → voices → documents, clean-up.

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
