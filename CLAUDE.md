# CLAUDE.md — AI Murder Mystery (剧本杀)

> Entry point for AI coding agents. Read this first, then `docs/agent/`.
> This file is auto-loaded by Claude Code each session. Keep it short; put detail in `docs/agent/`.

## What this is

「提灯问案」, a Chinese detective game for tablets and phones, played in the browser. **Detective mode** (default) runs an
authored case on a pure rules engine, alone or with up to three partners; a language model only improvises small talk.
**Classic mode** (入局模式) is a 剧本杀 on the same cases, in which humans and the model play the suspects.
Next.js App Router, better-sqlite3, Server-Sent Events, Vercel AI SDK (`ai`) with Google Gemini or Anthropic Claude.

## Agent harness — read these before working

The durable knowledge for this repo lives in **`docs/agent/`**. Treat it as your shared brain.

| File | What it holds | When to read / update |
|------|---------------|-----------------------|
| `docs/agent/README.md` | How the harness works + onboarding checklist | First time in the repo |
| `docs/agent/ARCHITECTURE.md` | System map: data flow, modules, routes, tools | Before touching engine/agents/routes |
| `docs/agent/DECISIONS.md` | Decision log (ADR-style) — *why* things are the way they are | Before changing an architectural choice; append when you make one |
| `docs/agent/PITFALLS.md` | Gotchas that already bit us (env, framework, runtime) | Before debugging; append when something surprises you |
| `docs/agent/KNOWN-ISSUES.md` | What is wrong or unproven right now, and the limits by design | Pick work from here; delete what you fix |
| `docs/agent/BACKLOG.md` | Ideas and next steps, most valuable first | When KNOWN-ISSUES has nothing for you |
| `docs/agent/WORKING-MEMORY.md` | Short-term: current state, in-flight work, next steps, session handoff | Start & end of every session |

**Rule:** when you learn something non-obvious, write it down in the right file. Long-term facts →
ARCHITECTURE/DECISIONS/PITFALLS. Current-session state → WORKING-MEMORY. Bugs → KNOWN-ISSUES.

## Commands

```bash
npm install                        # deps are NOT committed; install first (node 22, npm 10)
npm run play                       # build if needed, serve on the home network, print address and QR code
npm run dev                        # next dev (localhost:3000)
npm test [name]                    # tests/*.test.ts in parallel; a name picks the matching files
npm run typecheck                  # tsc --noEmit
npm run lint                       # eslint (flat config; use the local binary, see PITFALLS)
npm run build
node scripts/dev/serve.mjs w17     # an extra instance; seed.ts, browser.mjs and tour.ts work on it (ARCHITECTURE)
```

## Hard rules (do not violate)

1. **Information isolation is the whole game.** An NPC's prompt may contain only *its own* private
   script + public info + its own memory — never another NPC's secrets. Equally important: the
   *player* must not be able to read the solution (`case.truth`, `isKiller`, other characters'
   `privateScript`/`alibi.truth`/`secrets`). Clients only get projections that are assembled field by field
   (`lib/case-engine/projection.ts`, `lib/scenarios/projection.ts`); `tests/case-isolation.test.ts` stands guard.
2. **Don't deviate from the stack** without a DECISIONS.md entry: Next.js App Router + TS, Tailwind + the own
   component kit (`components/kit/`), Vercel AI SDK, Zustand.
3. **When you use a Claude model, use a current model id** and confirm it via the `claude-api` skill —
   do not copy stale ids from memory or old code.
4. **Claude does not open or write the scripts**: `content/**`, `data/cases/**`, `data/scenarios/**`, `.agy-runs/**`. They
   are written with agy (Gemini), see DECISIONS. Work with ids, counts and codes, with the development case
   `tests/fixtures/mini-case.ts`, and for real sizes with `node scripts/dev/serve.mjs w17 MM_WORDLESS=1`.

## Conventions

- Components: PascalCase (`TalkSheet.tsx`), hooks and helpers next to them: camelCase (`useWait.ts`). Everything in `lib/`,
  `scripts/`, `tests/` and the folders of API routes: kebab-case.
- Types: PascalCase interfaces in `types/case.ts` (detective mode) and `types/game.ts` (rooms, classic mode).
- Path alias `@/*` → repo root. Modules that tests load import values with relative paths ending in `.ts`.
