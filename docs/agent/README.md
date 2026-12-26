# Agent harness — how to use this

This folder is the **shared brain** for AI agents working on this repo. It exists so each new agent
can onboard fast and so knowledge compounds instead of being rediscovered every session.

## Onboarding checklist (do this first)

1. Read `/CLAUDE.md` (root) — the map and the hard rules.
2. Read `ARCHITECTURE.md` — how the system is *actually* wired.
3. Skim `KNOWN-ISSUES.md` — what is wrong or unproven; pick work from here, then from `BACKLOG.md`.
4. Skim `PITFALLS.md` — avoid re-stepping on known landmines.
5. Read `WORKING-MEMORY.md` — what the last session was doing and what's next.
6. `npm install`, then `npm run build` to confirm a green baseline before changing anything.

## The files

- **ARCHITECTURE.md** — long-term. System map, data flow, wired-vs-dead code. Update when you change
  how things connect.
- **DECISIONS.md** — long-term. *Why* the code is the way it is (ADR-style). Append when you make or
  discover an architectural decision. Mark "Discovered" items "Revisit" if they look unintentional.
- **PITFALLS.md** — long-term. Gotchas that cost time. Append the moment something surprises you.
- **KNOWN-ISSUES.md** — medium-term. What is wrong or unproven right now, and the limits by design. Add what you find,
  delete what you fix.
- **BACKLOG.md** — ideas and next steps, most valuable first.
- **WORKING-MEMORY.md** — short-term. Current session state, in-flight work, immediate next steps,
  handoff notes. Rewrite freely; this is scratch, not history.

## Working agreement

- **Write things down.** A fact you had to dig for is a fact the next agent will have to dig for.
- **Right file for the fact:** durable "how/why" → ARCHITECTURE/DECISIONS; "this bit me" → PITFALLS;
  "this is broken" → KNOWN-ISSUES; "where I am right now" → WORKING-MEMORY.
- **Keep the baseline green.** `npm test`, `npm run typecheck`, `npm run lint` and `npm run build` before declaring done.
  Screens are checked by eye in both engines (`scripts/dev/browser.mjs`).
- **Don't silently change architecture.** Add a DECISIONS.md entry.
- **Respect information isolation** (see CLAUDE.md hard rules) — it's the point of the game.

## Provenance

The harness and the first full review were made on 2026-06-30 (`reviews/`). The game was rebuilt from the ground up in
December 2026; the reasons are in DECISIONS.md.
