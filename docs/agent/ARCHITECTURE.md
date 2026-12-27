# Architecture map

> Long-term memory. How the system is actually wired **as built**.
> Last verified against code: 2026-12-27.
> Design documents: `docs/design/GDD.md` (rules), `ENGINEERING.md` (conventions), `VISUAL.md` (look),
> `CLIENT-API.md` and `KIT.md` (what a screen is built from), `SCRIPT-BRIEF.md` / `ART-BRIEF.md` (content).

## What it is

「提灯问案」, a Chinese detective game for tablets and phones, played in the browser. Two modes share rooms, seats,
realtime and the look:

| | Detective mode (`mode: 'detective'`, default) | Classic mode (`mode: 'classic'`) |
|---|---|---|
| Player | The detective, alone or with up to three partners | One of the suspects, others are played by humans or by the model |
| Drives the plot | An authored case and a pure rules engine; the model only improvises small talk | Phases, chat with the model, search, vote |
| Rules | `lib/case-engine/` | `lib/game-engine/` |
| Content | `data/cases/<id>.json` | The same cases through `classic-adapter.ts`, without the tutorial, or a scenario file that the host brings along |
| Client | `components/case/` + `lib/client/` | `components/room/` |

A game works without a model key: everything that matters is authored.

## Detective mode in one picture

```
content/cases/<id>/parts/*.json   written by agy, never opened by Claude
        │  scripts/case/build.ts   checks shape, references, fairness, solvability, classic mode
        ▼
data/cases/<id>.json + data/assets/<id>.json + <id>.rects.json
        │  scripts/case/bundle.mjs → lib/cases/bundle.generated.ts (static imports, server only)
        ▼
CaseFile ──────────┐                        types/case.ts holds all three
CaseState (room) ──┤ lib/case-engine: applyAction(file, state, action) → next state + outcome
                   └─ projectCase(...) → CaseView, the only thing that is ever sent to a browser
        │
        ▼  POST /api/room/[id]/case · /case/ask (stream) · GET /state · SSE /events
lib/client/case-store.ts  act() · askFreely() · useCase()      lib/client/moments.ts  present(outcome)
        │                                                              │
        ▼                                                              ▼
components/case/<screen>/  built from components/kit/          <Performance> plays lines, effects, new cards
```

- **`CaseFile`** is the authored case with the solution. **`CaseState`** is the progress, stored in the room.
  **`CaseView`** is assembled field by field in `projection.ts`; nothing is spread from the file, so a new field stays on
  the server until somebody picks it.
- The engine is pure: time, randomness and ids come in through the context, the input state is never modified, repeating an
  action never pays or punishes twice. `solver.ts` proves independently that a case can be finished and nothing can be lost.
- Stages: briefing → prologue → act1 → interlude → act2 → accusation → showdown → epilogue. Host only: begin, advance,
  accuse, withdraw, retry, reveal.

## Server

- **Store** (`lib/store/rooms.ts`): one SQLite file (`DATABASE_PATH`, default `./data/game.db`), one row per room with the
  room as JSON. Every change is a synchronous transaction (`changeRoom` / `updateRoom`) and raises `rev`. Finished rooms are
  deleted after 7 days, others after 60 quiet days. The room code is the save game.
- **Saved games and new versions of a case**: whenever a room is read, `lib/case-engine/reconcile.ts` fits its detective
  game to the case of today. Ids that are gone are forgotten, and what the players have done hands out what it gives now, so
  the rest of the engine only meets ids that exist. A detective room whose case is gone counts as gone too; a classic one
  whose case is gone or has other people in it answers 404 `outdated`.
- **Door** (`lib/room/access.ts`): every room route checks seat cookie, room and mode before any script is read, and gets the
  room, the player and in classic mode the scenario. A classic route answers 409 to a detective room and the other way round.
  Classic actions go through `takeClassicRequest`: seat first, then at most 8 KB of body, then the seat again, because an
  upload can outlast it. Seats are signed httpOnly cookies (`auth.ts`), `Secure` only when the request came over https,
  because home networks play over http.
- **Seats** (`lib/room/seats.ts`): sitting down, leaving and being asked to leave, the same in both modes. No two people in a
  room have the same name, and in the lobby a newcomer takes over a seat that somebody of that name has left.
- **The next game** (`lib/room/again.ts`): a finished room remembers the room in which its players go on and who sits where
  there. Whoever asks first opens it, everybody else gets a seat in it. A view only says who has opened it (`nextGameBy`).
- **Names of the options** (`lib/cases/option-ids.ts`): explanations, methods and motives leave the server under names that hold
  for one room (HMAC with the secret in `lib/room/secret.ts`), and in the order of these names. In a case file they are letters,
  and an author who likes to put the right answer second does so everywhere. Whatever drives the game from outside, a test or a
  robot, therefore finds an option by its text (`tests/support/options.ts`).
- **What the assistant says** is in the case (tips) or in `lib/case-engine/assistant-lines.ts` (everything else). The list of the
  recordings is made from these two, so a sentence that is written anywhere else has no voice.
- **Refusals** (`lib/room/errors.ts`): whoever finds that a request has to be turned away throws `Refusal(code, text)`, and
  `route()`, which wraps the routes of both modes, answers `{ code, error, issues? }` with one HTTP status per code. The text is
  shown to the player, so it is Chinese and says what to do. Thrown inside `changeRoom` it also undoes the change.
- **Requests** (`lib/room/requests.ts`): strict schemas. Actions carry a `requestId`; the room keeps the last 50 replies, so
  a repeated request gets its first outcome again.
- **Who is there** (`lib/room/streams.ts`, `presence.ts`, `host.ts`): presence is the number of open event streams, not a stored
  flag. A page answers every ping (20 s, `MM_PING_MS`) and says so when it is put away; a stream with two pings unanswered is
  closed. 90 s (`MM_HOST_GRACE_MS`) after the host's last stream closed, an online player stands in, and in a running classic game an
  NPC plays the character of whoever is gone. Both are given back on return. With nobody left in the room nothing changes.
- **Realtime** (`lib/realtime/`): in-process bus, one container. In detective mode events only say that something changed
  (`case_changed`, `ping`) and the view is fetched; in classic mode the lines of the table, the words of an NPC while it speaks
  and new public clues travel in the event itself.
- **Model** (`lib/agents/llm-provider.ts`): `generateReply(request, onText?)` is the only way to a model. It never throws; a
  failure comes back as offline / busy / timeout / failed / empty / refused. All rooms together make at most 60 calls a
  minute, and a player asks one question at a time and 20 a minute (`lib/room/questions.ts`). Defaults: `gemini-3.5-flash-lite`,
  `claude-haiku-5-5`. `case-npc.ts` answers free questions with a prompt that holds what the person may say out loud and
  nothing else; markers for mood and topic are cut out while streaming (`reply-markers.ts`). `MM_FAKE_LLM` replaces the
  model in development and tests.
- **Characters played by the model** (classic mode): `lib/scenarios/testimony.ts` keeps what somebody may say truthfully, what
  they claim and what they only admit when caught apart from their secrets, for the prompt and for the player who plays them.
  `lib/agents/npc-memory.ts` summarizes old talk and replaces only what it has summarized.
- **Classic mode**: `lib/game-engine/flow.ts` lists the phases, `phase-manager.ts` says what each allows, and `phase-gate.ts`
  refuses the rest inside the transaction that changes the room. `room-engine.ts` starts, moves on, counts votes and hands the
  seats of absent players to the model. An imported scenario passes `lib/scenarios/import.ts`: `schema.ts` (shape and
  references), then `solvability.ts` (can every clue be found). `node scripts/validate-scenario.ts <file>` lists all that is
  wrong with a file.

| Route | |
|---|---|
| `POST /api/room` | Create: `{ mode, caseId, hostName, … }` → `{ roomId, code, playerId }` and the seat cookie |
| `GET /api/cases` | The shelf: public cards, each with the games this browser has a seat in (both modes, the last one first) and the best rank. At the end a `loose` card for every classic game with a script of somebody's own |
| `POST …/again` | Both modes, after the end: a seat in the next game → `{ roomId, code }` and its cookie |
| `GET /api/room/resolve/[code]`, `POST …/join`, `POST …/kick` | By code, at any time during a case. Tells those outside what the case is about, how far it has got and what it looks like |
| `GET …/state` | `CaseView` or `PlayerRoomView`, by mode |
| `POST …/case`, `POST …/case/ask` | Detective mode: one action, one free question (SSE) |
| `start`, `advance`, `group-chat`, `private-chat`, `investigate`, `present-clue`, `vote` | Classic mode |
| `GET …/events`, `POST …/events` | SSE for both. The page answers its pings and says when it is put away |

`app/room/[code]/page.tsx` looks the room up on the server (rate limited like `resolve`) and renders `<CaseRoom>` or
`<RoomClient>`.

## Client

- `lib/client/` owns everything screens must not touch themselves: requests, reconnecting, history, sound, storage, touch,
  keyboard, wake lock, install, updates. See `docs/design/CLIENT-API.md`.
- The open screen lives in the address, behind the `#` (`#s=scene&id=…`, layers as `l=`). In every stage but the two acts, `view.stage`
  decides what is shown.
- `components/kit/` is the look: materials (paper, brass, vermilion, cord, lamp), controls and the stage performances.
  `<Stage theme>` measures its own box and sets `data-layout` (`wide` / `tall` / `short`) and `data-size`.
- `components/shared/` is what both modes and the front page use: settings, invitation, QR code, signature, the names of the
  phases, the case in hand (the shelf comes back to it), the pages for what has gone wrong.
- `components/case/index.tsx` opens the connection; `shell/Screen.tsx` maps stages, `shell/Investigation.tsx` maps the five
  sections; every screen has its own folder and reads `useView()`.
- `components/room/RoomClient.tsx` does the same for classic rooms: `lib/client/classic/store.ts` holds the view and everything a
  player can do, `shell/Room.tsx` maps the phases (lobby, script, search, talk, vote, reveal), and `file/` is the case file that
  opens over all of them.
- What a player is told without having asked goes three ways: `moments.ts` plays it on top of everything (what they have found
  or done themselves), `feed.ts` shows a slip of paper (what they have to know) or one line on the plate (what the others did,
  in the words of `news.ts`). `unseen.ts` keeps the red dots.
- `room-sync.ts` keeps the view of a room up to date in both modes: the stream says that something has changed, the change is
  fetched, and every silence is treated as a break.
- Installable web app: `app/manifest.ts`, `public/sw.js` (hashed files and the kit's textures
  come from the cache, the latter are renewed behind it for the next visit).

## Information isolation (the first rule)

1. The browser gets `CaseView` / `PlayerRoomView`, never a case, a state or a scenario. Unknown and locked ids give the same
   answer. Totals and remainders that would hint at the solution are left out.
2. Pictures are named by content hash and only listed once earned.
3. Client code must not import `data/cases/**`, `lib/case-engine/**` or any case JSON.
4. A prompt holds only what that person may know now. Player text is cleaned before it goes in (`player-text.ts`).
5. Error messages, logs and test output carry ids and codes, never authored text.

Covered by `tests/case-isolation.test.ts`, `case-classic`, `npc-case`, `info-isolation`.

## Content and assets

| Step | Tool |
|---|---|
| Script: outline → three writers → merge → audit → voices → blind playtests | `.agy-runs/*.sh` with agy and codex; see `docs/design/SCRIPT-BRIEF.md` |
| Compile and check | `node scripts/case/build.ts <id> --warnings --write` |
| Play in the terminal | `node scripts/case/play.ts <id> <save> …` |
| Pictures: brief → codex image tool → find the objects → repair → webp | `scripts/assets/case-art.sh <id> <theme>` (`run-jobs`, `locate-hotspots`, `build-images`, `place-marks`, `place-details`) |
| Put every light on its thing, after the pictures or boxes of a scene have changed | `scripts/assets/place-marks.mjs <id>`; then `npm test case-scene` |
| Put every pencil ring on its detail, after pictures of evidence have changed | `scripts/assets/place-details.mjs <id>`; then `npm test case-closeup` |
| Correct one thing in a finished picture | `scripts/assets/edit-pictures.mjs <id> <theme> <edits.json>`: codex repaints it from the present one, another look compares both |
| See what the briefs have left behind, or accept it | `run-jobs.mjs … --stale`, `--accept` |
| Sound | `audio-jobs.mjs` → `build-audio.mjs` → `public/audio/`, `data/assets/audio.json` |
| Voice-over, once the text is final | `scripts/assets/voices/` (README there) → `public/voices/<id>/`, `data/assets/<id>.voices.json`; `lib/cases/voices.ts` adds the recordings to the lines |
| Title, icons, boards, seal, figures in the dark | `run-jobs.mjs scripts/assets/brand.jobs.json` paints them, `build-brand.mjs` → `public/brand/`, `data/assets/brand.json`, `public/icons/`, `public/ui/` |
| Typeface, after any words have changed | `scripts/assets/fonts.mjs`, also before every build → `public/fonts/`, `data/assets/fonts.json`; `npm test typeface` tells when it is out of date |

Raw pictures and job logs are in `.asset-runs/`, script drafts and logs in `.agy-runs/`; both are not committed.

## Development

- `npm run play` builds when a source file has changed since (`.next/built-from`) and prints the address and QR code for
  tablets on the same network. A room that is opened on `localhost` then still invites with the address of the computer in
  that network: `MM_HOME_PORT` → `lib/room/home-network.mjs` → `<meta name="home-origin">` → `components/shared/invite.ts`.
  Any other address in the address bar is passed on as it is.
- `npm test [name]` runs `tests/*.test.ts` in parallel with node's type stripping. Modules that tests load use relative
  value imports with `.ts`; `@/` only for `import type`.
- `node scripts/dev/serve.mjs wN` runs an extra instance (port 41NN, own build folder and database), with `--prod` on a build
  of its own, with `--of wM` on the one of another instance (starts in three seconds); `seed.ts` puts the development case at
  a chosen moment; `browser.mjs` takes screenshots in Chrome and WebKit at the ten supported sizes; `tour.ts` plays any
  case and photographs every screen; `talk.ts` tries a real model.
- The browsers may run elsewhere: `MM_BROWSERS=ws://localhost:9330/` in front of any script uses the ones of a Playwright
  server (`npx playwright-core run-server --port 9330`), for example inside WSL, where they need less memory and WebKit has
  sound.
- `scripts/e2e/` checks a running instance. Every script says at its top how it wants the server to be started.

  | Script | What it checks |
  |---|---|
  | `play.mjs`, `classic.mjs` | whole games of either mode, played with a finger: every control that is covered, too small, off the screen or dead, words that are cut off, dead ends (`robot.mjs` plays, `senses.mjs` is what it sees and feels inside the page) |
  | `matrix.mjs` | the last test of a build: whole games of every case with both of them, several at a time, can be interrupted |
  | `api.mjs` | every route over plain http: who may do what, what may never be in an answer, limits |
  | `flow.mjs`, `device.mjs` | what lies between the game and the browser: bad lines, two players, sound, cache, history, press |
  | `board.ts`, `documents.ts` | the deduction board with every text at the length that the validator allows; whether what a ring on a document reveals is in sight at once. Both at all sizes of `screens.ts`, which adds an iPad with every bar of Safari and an iPhone with its notch |
  | `cast.mjs`, `news.mjs` | the group portrait of classic mode, whoever is under the finger is meant; the line about what the others do, which may not lie on anything |

  A script that needs both engines goes through `eachBrowser` in `browser.mjs`: one at a time, closed before the next one
  starts, since two scripts that each hold a browser and wait for a second one would wait forever.
- `tests/fixtures/mini-case.ts` is the development case. It only shows up outside production or with `MM_FIXTURE_CASE`.
- Its texts are 2–10 times shorter than those of the real cases, so no screen is finished before it has been seen with
  their size: `serve.mjs wN MM_WORDLESS=1` serves the real cases with every Chinese character replaced
  (`lib/cases/wordless.ts`), `seed.ts … --case <id>` and `tour.ts wN <id>` work on them. Nobody learns the story that way.

## Deploy

`Dockerfile` + `docker-compose.yml` (volume at `/app/data` for the database and `seat-secret`, which signs the seats unless
`ROOM_AUTH_SECRET` is set). The last stage has no development packages and runs as uid 1001, which may only write to
`/app/data`. An open event stream keeps `next start` from ending on SIGTERM, hence the short `stop_grace_period`. What a proxy
in front of it has to do is in README.md.
Cache headers are in `next.config.ts`: folders with hashed file names are kept for a year, `/ui` is shown from the
cache and asked for again behind it, icons are kept for a day, `/sw.js` is never kept.
Installing, offline start and wake lock need https; over http on a home network the game itself is complete.
