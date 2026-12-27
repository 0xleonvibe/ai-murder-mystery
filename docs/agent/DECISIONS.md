# Decision log (ADR-style)

> Long-term memory of *why*. Append a new entry when you make or discover an architectural choice.
> Newest on top. Format: date — title — Status — Context / Decision / Consequences.
> "Discovered" = inferred from the codebase, not necessarily a deliberate choice; flag for revisit.
> Entries before 2026-12-26 are about the classic mode and its server; what no longer exists is left out (see git).

---

## 2026-12-27 — The game cuts its own font files — Accepted
**Context:** Everything is set in Noto Serif SC, which the npm package delivers in about a hundred slices per weight range.
The home page fetched 33 of them (2.3 MB), a whole case 3.5–4.4 MB and the Tang case 11 MB, because two rare characters
lie in one big slice. Text stood in another typeface for up to four seconds.
**Decision:** Every word except the names of players and what the model improvises is known before the build. So
`scripts/assets/fonts.mjs` collects the characters and cuts variable woff2 files: one for the interface, two for each case
(the opening; the rest). `app/Typeface.tsx` declares them under the family name `Tideng Serif`. The slices of the package
stay as a fallback under their own name: under a shared one Chrome fetches them all as well. New dev dependency
`subset-font` (harfbuzz as wasm, no Python).
**Consequences:** The home page needs 0.33 MB of type, a whole case 0.64–0.78 MB. `npm run build` cuts by itself; after a
change of texts run `node scripts/assets/fonts.mjs` and commit `public/fonts/` with `data/assets/fonts.json`, or
`npm test typeface` fails and says so.

## 2026-12-27 — What the others do waits until a player has finished — Accepted
**Context.** Every change of a room used to reach all screens at once. On a slow network the next round appeared before the
answer to one's own move, and whoever was still reading a cutscene, typing a question or turning a piece of evidence was
pulled into the next act.
**Decision.** The case store shows nothing new while an own action waits for its answer (free questions excepted), and the queue
of moments keeps back a change of stage for as long as a screen holds on to something (`useHold` in `lib/client/moments.ts`).
Meanwhile one line says who has gone on, with 「跟上」 next to it; whoever touches nothing for 90 seconds is taken along. Cutscenes
that are over can be played again from the timeline (`CaseView.pastCutscenes`).
**Consequences.** A screen may be a stage behind the server. What it sends then is refused (`wrong_stage`) and takes the player
along. A new screen on which something can be left half done has to register with `useHold`.

## 2026-12-27 — Classic mode has words and goals of its own in every case — Accepted
**Context.** Classic mode used what detective mode needs: statements that a detective takes down, cards that somebody hands
over, blurbs that speak to a detective. Two readers went through whole games of all three cases without a model, which is how
most people will open it first. After two to four lines a stand-in had nothing left but stock phrases, the same for everybody
and for every century; suspicion counted how often a name appears in the clues, so the table fell on witnesses; three fixed
goals gave full points to people who had just lost.
**Decision.** A case may carry a part `classic` (`ClassicPart` in `types/case.ts`, checks in
`lib/case-engine/validate-classic.ts`, rules for its author in `docs/design/SCRIPT-BRIEF.md` section 10): first words, answers
about everybody else, short phrases in each person's own voice, what they say once a claim is broken, whom they spare, which
cards can be pocketed, and goals that the server can judge, six points for everybody. A stand-in suspects by what everybody at
the table can check, a claim that was said aloud and a card that breaks it, never by who did it.
**Consequences.** Everybody has the same number of phrases and the same points, so that no list gives the culprit away. Cases
without the part and scripts that a host brings along work as before (see the entry on the generic scoreboard, 2026-07-03).

## 2026-12-27 — Answers leave the server under names of their own — Accepted
**Context.** Explanations, methods and motives were sent under the letters of the case file. An author who likes to put the right
one second does so everywhere, and whoever has played a case once could tell others which letter to press.
**Decision.** `lib/cases/option-ids.ts` gives every option a name made from the room and the server's secret, and lists them in the
order of these names. Only the routes translate; the engine, saved games and the scripts in `scripts/case/` keep the letters.
**Consequences.** A robot or a test that talks to a running server has to choose by the text of an option, not by its id.

## 2026-12-27 — A script is judged by blind players, and a new draft by blind comparison — Accepted
**Decision.** Two things decide whether a case is good enough, and neither is an opinion about the text alone. Models that know
nothing about the case play it to the end through `scripts/case/play.ts` and keep a diary of what they suspect and when. And when
a draft is rewritten, three judges read the old and the new one side by side, as `one` and `two` in changing order, without
being told which is newer; the new one is kept only if at least two of three prefer it. Afterwards its author takes back the
passages in which the older draft was better.
**Why.** Every audit said "solvable, fun 8 to 9" about second drafts in which, as the blind players then showed, the text did the
reasoning for them: what a question on the board asks was already said in an answer or under a find. Scores given to a single
draft hardly moved between two versions (writing 6 and 6, surprise 4 and 5), while the comparison was clear (all eleven verdicts
that were given preferred the draft that leaves the last step to the player). The rule itself is in `docs/design/SCRIPT-BRIEF.md`,
and `scripts/case/repeats.mjs` counts how much a script repeats itself.

## 2026-12-27 — Next.js 16.5.3, and nothing left of the old component library — Accepted

**Context.** `npm audit` named 30 packages with known holes. Next.js 16.1.6 was one of them (critical); most others only came
along with the `shadcn` command, which nothing used any more.
**Decision.** Next.js and its ESLint rules 16.5.3, better-sqlite3 12.11 (ready-made files for Node 22 to 26). Removed: shadcn,
radix-ui, lucide-react, class-variance-authority, tw-animate-css and `components.json`. `npm audit` now reports nothing.
**Why.** Everybody in the same Wi-Fi reaches the server of a game evening.
**Consequences.** `npm audit` belongs to every release. An update of Next.js is tried in a copy of the project first, with types,
lint, tests, build and one game of the robot: running servers use the same `node_modules`.

## 2026-12-26 — The narrator speaks, and the characters where the story turns — Accepted

**Decision.** Cutscenes, first meetings, broken lies, the confrontation and the closing pages are spoken; the other answers
stay silent, with the sound of writing. The recordings are made beforehand on a graphics card of our own and shipped like
pictures (`VoiceClip`, added to a line on the server by `lib/cases/voices.ts`). Qwen3-TTS invents the voices and reads what is
calm, VoxCPM2 plays the moods, both Apache 2.0. Whatever carries a mood is recorded several times, and a model with ears picks.
**Why.** Blind comparisons with our own test lines: Qwen3-TTS keeps the person but hardly acts (mood 3.4 of 10). VoxCPM2,
going on from a sample of the mood, was convincing in every second take, and the best of three was good for each of the five
lines. Speaking everything would be more than four hours of recordings, several takes each, for somebody to listen to.
**Consequences.** A recording belongs to a speaker and the exact text. A line that is changed falls silent until
`scripts/assets/voices/` has run again. Nothing depends on being heard: every word is on the screen, and 设置 has a slider.

## 2026-12-26 — A saved game follows the case as it is today — Accepted

**Context.** Rooms live for weeks, and their case may be corrected in the meantime. The state of a detective room consists of
ids: people, places, cards, questions, rounds of the showdown.
**Decision.** Whenever a room is read, `reconcile(file, state)` fits the state to the case: unknown ids are forgotten, and
what the players have already done hands out what it gives now. A classic room with other people in it than at its start
cannot go on and says so (`outdated`).
**Why.** One place instead of a guard at every lookup. A copy of the case in every room would raise no such question, but
keep the mistakes that were corrected.
**Consequences.** The engine can rely on every id in a state. Whoever corrects a case leaves the ids alone: a suspect or a
question with a new id is a new one, to be met or solved again.

## 2026-12-26 — Generated content is labelled on the title screen and under 设置 → 关于 — Accepted

**Decision.** `BRAND.origin` says that script, pictures and sound were generated and that free answers are improvised by a
model. It stands on the title screen, small but readable, and in the settings. Nothing else in the game mentions AI.
**Why.** Since 2025-09-01 services in mainland China have to label generated content at its beginning
([《人工智能生成合成内容标识办法》](https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm), Art. 4). Players anywhere deserve
the same.
**Consequences.** The sentence has to stay true: change it when a part is made in another way.

## 2026-12-26 — One key for every theme's music — Accepted

**Decision.** All pieces of a case share a key (tutorial C minor, storm A minor, Tang D minor, Shanghai G minor). A calm and
a tense version are only paired when their harmony matches (we asked for a chroma correlation of at least 0.5).
**Why.** Investigation and tension run at the same time and are mixed according to what happens; two keys at once sound
like a fault.

## 2026-12-26 — What has been tried is part of the case, not of the device — Accepted

**Decision.** Cards shown to somebody, statements attacked in vain, wrong connections and the hints already heard are kept
in `CaseState` and come back in the view (`SuspectView.shown` and `tried`, `DeductionView.proof`, `options[].wrong` and
`hint`, `HotspotView.gave`, `CaseView.hint`). Screens keep no notes of their own.
**Why.** They used to live in the browser: a reload forgot them, and partners paid for the same mistake twice.
**Consequences.** A view may tell what was tried, never how close it was, except where the game has said so already
(「方向对了，还差点什么」).

## 2026-12-26 — The room is the save game — Accepted

**Context.** Detective rooms are played over several evenings on tablets that lock, switch networks and lose tabs.
**Decision.** Progress lives on the server only. The room code and a signed seat cookie (180 days) lead back to it.
Finished rooms are deleted after 7 days, all others after 60 quiet days. Players may join or return at any time during a
case. When the host is gone for 90 seconds, somebody who is online stands in and hands back on return. Changes carry a
`requestId`, so sending one twice is harmless, and every change raises `rev`, so an old answer never replaces a newer view.
**Why.** No account, no export, nothing to lose with a browser tab.
**Consequences.** Clearing cookies gives up the seat (the code still lets the player in as a new detective). Best ranks
have to be kept on the device, because the rooms they came from disappear.

## 2026-12-26 — One entry to the language model, small fast models by default — Accepted

**Context.** Four call sites talked to the SDK on their own. Failures looked like empty answers, and the model ids had
gone stale.
**Decision.** `generateReply` in `lib/agents/llm-provider.ts` is the only way to a model. It never throws and returns a
reason when nothing usable came back. Defaults are `gemini-3.5-flash-lite` and `claude-haiku-5-5`; `gemini-helium` and
`claude-sonnet-5-6` are supported options. The parameters per model live in `SETTINGS`; sampling parameters are not sent.
`MM_FAKE_LLM` stands in for the model in development and tests.
**Why.** A suspect has to start answering within a second or two, and an answer is one to three sentences. Quality comes
from the authored lines around it.
**Consequences.** Without a key, or when a call fails, a suspect says one of the authored `deflections` and the assistant
suggests a more specific question. The game must stay complete that way.

## 2026-12-26 — Case scripts are written by Gemini (agy), not by Claude — Accepted

**Decision.** `content/cases/**`, `data/cases/**` and `data/scenarios/**` are written and edited only through agy
(`gemini-4-carbon-high`) with the briefs in `docs/design/SCRIPT-BRIEF.md` and `ART-BRIEF.md`. Claude agents do not open
them; they work with ids, counts, validator codes and scores, and develop against `tests/fixtures/mini-case.ts`.
**Why.** The owner's call.

## 2026-12-26 — Art and sound are generated in batches and shipped by content hash — Accepted

**Decision.** `scripts/assets/` turns job lists into files through the Codex CLI and post-processes them: pictures to
`public/cases/<id>/<hash>.webp` plus `data/assets/<id>.json`, sound to `public/audio/<hash>.m4a` plus
`data/assets/audio.json`. A rerun repaints only what changed.
**Why.** File names must not tell a player what is in them (`knife.webp`), and hashed names can be cached forever.
**Consequences.** Never link to a raw file name; go through the manifest, which the server filters down to what the
player has already seen.

## 2026-12-26 — Look and stack additions for the rebuild — Accepted

**Decision.** One visual direction, the case file (`docs/design/VISUAL.md`), built as `components/kit/`; shadcn/ui is no
longer the base of new screens. New dependencies: `motion` (animation), `@fontsource-variable/noto-serif-sc`
(self-hosted, sliced), `uqr` (QR codes), `zod` (case schema); dev: `playwright-core`.
**Why.** The materials (paper, brass, cinnabar) are pre-rendered bitmaps, which shadcn's flat primitives fight against;
system fonts differ too much between iPad and Android for a design that is mostly type.

## 2026-12-26 — Detective mode: an authored case engine with the LLM as improviser — Accepted

**Context.** The game asked an LLM to carry the plot, so whether a case could be solved depended on what a model
happened to say, and nothing worked without a key.
**Decision.** A second mode (`Room.mode = 'detective'`, now the default for new rooms) runs on `lib/case-engine/`: a
pure, deterministic reducer over an authored `CaseFile`. Evidence, statements, contradictions, deductions, showdown and
endings are all written down and machine-checked for solvability (`scripts/case/build.ts`). The model only answers free
questions; what it says never becomes evidence. Humans play detectives, all suspects are NPCs. The old play-as-a-suspect
flow stays as 入局模式 on the same cases.
**Why.** Fair, always solvable, playable offline; a model can only leak what it was told, and secrets enter its prompt
only after the player has exposed them (`hides[].revealedWhen`).
**Consequences.** Three layers must stay apart: `CaseFile` (authored) and `CaseState` (progress) are server-only,
`CaseView` is built field by field by `projectCase` and is the only thing a client gets. Rules live in
`docs/design/GDD.md` §3 and are tested in `tests/case-*.test.ts`; change all three together. The model keeps being
chosen by the server; Gemini is the default because of latency.

## 2026-07-04 — GM narration is scenario-authored (keyed by GamePhase), defaults are scenario-neutral — Accepted
**Context (F4-c):** `PHASE_NARRATIONS` held storm-mansion-flavored text ("暴风雪已封山", "破解密室与毒物来源") yet was
the generic default for every scenario — the visible half of KI-032/KI-057. The legacy `scenario.phases[]` array
carried positional `gmScript`, but positional mapping is fragile once flows vary (quick drops phases).
**Decision:** Add `Scenario.narrations?: Partial<Record<GamePhase, string>>` — an EXPLICIT phase-keyed map, not the
positional `phases[]` — and `narrationForPhase(phase, scenario) = scenario.narrations?.[phase] ?? PHASE_NARRATIONS[phase]`.
Rewrite `PHASE_NARRATIONS` scenario-neutral; move storm-mansion's flavor verbatim into its JSON `narrations`. Net:
storm GM text is byte-identical (now sourced from the scenario), every other/future scenario gets clean defaults.
`phaseDurations` follows the same keyed pattern (display-only chip). The positional `scenario.phases[]` stays as dead
legacy (superseded).
**Consequences:** Narration is delivered server-side as the GM chat message (not projected as scenario data); only the
public `phaseDurations` rides the projection. New scenarios author their own phase text without engine changes.

## 2026-07-04 — Auto-advance is a persisted deadline + client trigger, not a server timer — Accepted
**Context (F4-d):** Async play / no-host-offline-stall wants phases to advance on a clock. A server-side setTimeout per
room is lost on restart and adds stateful infra; it also collides with the D2 disconnect/host-handoff logic.
**Decision:** Opt-in per room (`Room.autoAdvance`). On each phase entry the server stamps a PERSISTED
`Room.phaseDeadline = now + phaseDurations[phase]` (pure `phaseDeadlineFor`; undefined when off / at REVEAL / no
duration). No server timer: the client shows a countdown and, once the deadline passes, POSTs `advance {auto:true}`;
ANY member's tab may fire it (cooperative), and the server re-validates `autoAdvance && now >= phaseDeadline` inside the
atomic mutator, applying **force semantics** so VOTING never stalls on an absent human (NPC votes keep ≥1 vote; a tie
still triggers the single revote + resets the deadline). C2's `expectedPhase` guard collapses concurrent client triggers
to one. Restart-tolerant because the deadline is state, not a live timer.
**Consequences:** The manual host-only advance path is byte-for-byte unchanged (auto is purely additive authority gated
on the deadline). `autoAdvance`/`phaseDeadline` are public (a countdown). A member can only advance what the deadline
already permits — no early-advance grief.

## 2026-07-04 — Custom (UGC) scenarios live on the room, gated by an offline solvability analyzer — Accepted
**Context (F2-tail):** To let hosts bring their own scenarios we need somewhere to put an imported scenario and a way to
reject broken ones. A global mutable registry means shared state, HMR hazards, cross-room bleed, and orphan persistence.
**Decision:** Two parts. (1) `lib/scenarios/solvability.ts` — a pure, LLM-free `analyzeSolvability`/`analyzeAllFlows`
that proves a scenario is *winnable* under every shipped flow (clue reachability within the flow's investigation ceiling,
prereq round-monotonicity, exactly-one-killer, no dangling relationship/timeline refs), complementing `validateScenario`
(which only proves well-formedness). (2) The full imported scenario is stored ON THE ROOM (`Room.customScenario`), NOT in
a registry; every route resolves via `getRoomScenario(room) = room.customScenario ?? getScenarioById(room.scenarioId)`.
Import happens at room creation: 256KB cap → `validateScenario` → `analyzeAllFlows` gate (reject unsolvable) → store.
**Consequences:** `customScenario` carries secrets but is SERVER-ONLY — it resolves through the same per-player
`projectRoomForPlayer` as built-ins (which builds the view field-by-field, never spreads `room`), so isolation is
identical and was runtime-probed + regression-tested. Custom scenarios are self-contained, GC'd with the room (TTL), and
can't pollute the built-in catalog. Built-in rooms are byte-for-byte unchanged (customScenario undefined → registry
fallback). This is the safety gate any future LLM-generated content must also pass.

## 2026-07-03 — Public scenario catalog is a field-by-field projection; picker wires the existing registry — Superseded on 2026-12-26 (`GET /api/cases` serves both modes)
**Context (F2 step 1):** The `registry.ts` already validated + registered scenarios generically, but the home
page hardcoded `scenarioId:'storm-mansion'`. Exposing a scenario list to the client risks leaking solution data
(characters, `case.truth/method/motive`, `isKiller`, secrets, clues) if done carelessly (e.g. spreading the
`Scenario`).
**Decision:** Add a `ScenarioCard` type carrying ONLY public metadata (id/title/description/playerCount/
difficulty/estimatedDuration/atmosphere) and a `toScenarioCard` that builds it **field-by-field** (never spreads
the scenario). `GET /api/scenarios` (no auth — public catalog) returns `listScenarioCards()`; the home page
fetches it and renders a picker feeding `scenarioId` into room creation, falling back to `storm-mansion` if the
catalog hasn't loaded. Room-creation/auth/projection logic is unchanged.
**Consequences:** Any new public catalog field must be added explicitly to `ScenarioCard` + `toScenarioCard`
(the field-by-field rule is the isolation guard — do not switch to a spread). The later F2 tail (random-killer
variants, LLM generation, UGC import) layers on top of this registry/endpoint and is still open.

## 2026-07-03 — REVEAL objectives scoreboard is computed generically, not authored per scenario — Accepted, for cases with a part of their own superseded on 2026-12-27
**Context (F3):** Non-killers had no scored reason to conceal or deduce. The backlog named machine-checkable
objective types (not_accused / vote_correct / secret_hidden). One option was to annotate each character's
free-text `objectives` in every scenario JSON with a checkable condition.
**Decision:** Compute the scoreboard **generically at reveal time** from data `buildReveal` already has (killer,
`tally`, `ballots`, `accusedCharacterId`, `groupCorrect`, `cast`) — no scenario-data authoring. Killer → one
`escape` objective (+2 if not caught); non-killers → `not_accused` (not the group's accused), `secret_hidden`
(zero votes — a machine-checkable proxy for "stayed off everyone's radar"), `vote_correct` (their ballot
fingered the killer), +1 each. `RevealInfo.scoreboard: ScoreCard[]` lives only inside `reveal` (attached only in
the REVEAL phase), reads NO private per-character data, and works for every current/future scenario for free.
**Consequences:** `secret_hidden` is a proxy (0 votes), not literal secret-leak tracking — revisit if we ever
track which secrets actually surfaced. If a scenario ever wants bespoke per-character objectives, layer an
optional annotated path on top; the generic default must remain so unauthored scenarios still score. If a
killer *faction* (>1 killer) is ever added, the escape/`groupCorrect` logic must change together with the
exactly-one-killer validation invariant (see the LLM/validation ADR) and the win/loss `outcome` table.

## 2026-07-03 — A chat message's real playerId never leaves the server; clients render via authorPublicId — Accepted
**Context (KI-066):** `playerId` is the seat auth credential (KI-034: never project a real player id). But
group-chat stored `playerId` on the `ChatMessage`, and it reached clients two ways — `groupChatHistory`
projected verbatim + the `group_message` SSE broadcast — re-leaking the credential to every member.
**Decision:** Keep `playerId` on the STORED message (server-only; `room-group-chat` labeling reads it), but
strip it at every client boundary. Added `ChatMessage.authorPublicId` + `toPublicMessage(message,
publicIdByPlayerId)` in `projection.ts` (drops `playerId`, attaches the author's non-secret `publicId`), applied
to `groupChatHistory` and every private thread in `projectRoomForPlayer`, and to the single player-authored
broadcast (`group_message`) in the group-chat route. Clients detect their own messages via
`authorPublicId === you.publicId`, never the real id.
**Consequences:** ANY new code path that puts a player-authored `ChatMessage` on the bus or in a projection MUST
route it through `toPublicMessage` (or omit `playerId`). The rule "no real playerId on a message leaving the
server" is now regression-tested (info-isolation, group + private). Server-side reads of `message.playerId` are
fine — they run before projection.

## 2026-07-03 — Human↔human private chat is a projection-merged pair of directed threads — Accepted
**Context (F5):** Private threads are keyed `${senderPlayerId}:${targetCharacterId}`. For NPC targets the LLM
replies into the same thread. Human targets were blocked (400). A naive fix (two separate half-threads, A→X and
B→Y) reads as two disjoint conversations.
**Decision:** Store each direction in the SENDER's own thread (no shared thread, no LLM for human targets) and
emit a signal-only `room_state` event (private content never touches the room-wide bus). The PROJECTION
assembles the conversation: for the requesting player it merges, per counterpart character, their OUTGOING
thread (`me:character`) with INCOMING threads where another human messaged the character THEY play
(`otherPlayer:myCharacter`), sorted by timestamp. Isolation falls out of the key math: a player only ever reads
`me:*` (theirs) and `*:myCharacter` (addressed to them) — never a third party's thread — and every message is
sanitized via `toPublicMessage` (KI-066) so a counterpart's credential never leaks.
**Consequences:** A human↔human conversation is physically two directed threads unified only at projection time;
any future feature that reads `room.privateChats` directly (not through the projection) must apply the same
`me:* ∪ *:myCharacter` visibility rule + sanitization. A seat taken over by an NPC (D2) is treated as an AI
target by the route (`characterControl.kind==='npc'`) and the UI (`controlledByNpc`), so a disconnected human's
seat correctly falls back to LLM replies.

## 2026-07-03 — The phase flow is data (`Room.phaseSequence`), not a hardcoded const — Accepted
**Context (F4-a):** `PHASE_SEQUENCE`, the round→phase map, and `getNextPhase` were hardcoded module state in
`phase-manager.ts`, with a second copy of the round map in `room-engine.ts` (KI-032). `Scenario.phases` existed
but was dead. Every scenario was forced into the fixed 10-phase storm-mansion shape.
**Decision:** A *flow* is an ordered `GamePhase[]` (`lib/game-engine/flow.ts` — `FLOWS`, `resolveFlow`). A room
carries its own `phaseSequence`, stamped at `createRoom`; `getNextPhase(current, sequence)` is parametrized on it
(defaulting to `FLOWS.standard`, and read sites fall back to it for legacy rooms). Per-phase *semantics*
(label / narration / capability config / round) stay keyed by `GamePhase` **type** (reusable across flows) —
a flow only chooses which phases and in what order. The round map is one `PHASE_ROUND` source of truth +
exported `roundForPhase`. `FLOWS.standard` reproduces the old sequence byte-for-byte, so F4-a is provably
zero-behavior-change (all pre-existing checks unchanged).
**Consequences:** `phaseSequence` is server-only in F4-a; F4-b adds it to the projection as *public game
structure* (not a secret) so the client renders the right step count. New scenarios/presets can define their own
walk without touching advance logic. GM narration text is still `PHASE_NARRATIONS` defaults (scenario-driven
override is F4-c).

## 2026-07-03 — A shorter flow stays solvable via a flow-aware investigation ceiling — Accepted
**Context (F4-b):** Clue availability gated on `clue.availableInRound <= round`, where `round` came from a fixed
`INVESTIGATION_1→1 / INVESTIGATION_2→2` map. Any flow with fewer investigation phases (the new `quick` flow drops
INVESTIGATION_2) would leave round-2 clues — the storm-mansion key evidence — permanently undiscoverable, i.e.
the case becomes unsolvable.
**Decision:** Compute the ceiling from the room's flow + scenario, not a fixed map: **the LAST investigation
phase in `room.phaseSequence` exposes every clue round the scenario authored** (`max(availableInRound)`); earlier
investigation phases expose only their ordinal. Standard `[I1,I2]` is byte-identical (I1→1; I2 is last→max=2);
quick `[I1]` → I1 is last → max=2, so all clues stay reachable. Proven by `tests/gameplay-investigation.test.ts`
(standard-unchanged + quick-solvable, with a guard that a round-2 clue actually exists).
**Consequences:** A "quick" player still gets the full evidence set, just fewer *searches* (the per-phase
`INVESTIGATION_BUDGET` is unchanged, so quick = one investigation phase = fewer total searches — an intended
depth/time tradeoff, not a solvability blocker). Any future flow with a different investigation-phase count
inherits solvability for free.

## 2026-07-02 — LLM provider is auto-selected from whichever key is present — Accepted
**Context (Batch E / KI-059):** `LLM_PROVIDER` defaulted to `google`. Setting only `ANTHROPIC_API_KEY`
without also setting `LLM_PROVIDER=anthropic` selected google with no google key, so `isLLMConfigured()`
returned false and **every NPC silently degraded to the canned offline line** — a common, invisible footgun.
**Decision:** When `LLM_PROVIDER` is set explicitly (`google`/`anthropic`) it is honored verbatim. When it is
unset/blank/unrecognized, `getLLMProvider()` now **auto-selects the provider whose API key is present**
(preferring the default, google). `streamChat` additionally emits a **one-time `console.warn`** when the
effective config is degraded (no keys at all, or an explicitly-selected provider missing its key while the
other provider has one). We do NOT throw and do NOT change the genuinely-no-key canned-line fallback — the
goal is to make a mute condition visible, not to fail closed.
**Consequences:** A single-key deployment "just works" without also setting `LLM_PROVIDER`. Behavior is
unchanged when both keys are set (google wins) or when `LLM_PROVIDER` is explicit. Offline tests (no keys)
still see `isLLMConfigured() === false`, preserving the summarizer/NPC no-LLM fallback paths.

## 2026-07-02 — Scenario validation enforces exactly-one-killer + referential integrity — Accepted
**Context (Batch E / KI-056):** `validateScenario` ran at startup but was weak — it only required "at least
one" killer and didn't check `availableInRound` ranges or relationship references, so authoring mistakes
(a stray second `isKiller`, a dangling relationship, a fractional round) could corrupt the reveal/voting at
runtime instead of failing fast.
**Decision:** The engine is **single-killer** today, so validation now requires **exactly one** `isKiller`
character (0 or >1 both throw), an integer `availableInRound ≥ 1`, and that every `relationships[].characterId`
references an existing character. (D6 already added cross-location clue-id uniqueness + acyclic prerequisites.)
Covered by `tests/scenario-validation.test.ts` over the real `storm-mansion.json` fixture.
**Consequences:** Bad scenarios fail at load, not mid-game. **If a future scenario needs a killer *faction*
(accomplices), relax the exactly-one check together with the reveal/win-loss logic that currently assumes a
single killer** (Batch F territory) — don't loosen it in isolation.

## 2026-07-02 — Housekeeping conventions: globalThis singletons, TTL sweep, per-IP limits — Accepted, (2) superseded on 2026-12-26
**Context (Batch E / KI-052/053/054/055):** low-severity robustness gaps in the SQLite store + SSE + public
lookup endpoint.
**Decision:** (1) Process-singletons that must survive Next dev HMR hang off `globalThis` (the db handle
`__roomsDb`, the prune timestamp `__roomsLastPrune`) — same pattern as `room-bus`'s emitter/conn-count maps.
(2) `finished` rooms are swept by a TTL (`ROOM_TTL_MS`, then 24 h, now 7 days) via `pruneFinishedRooms`, called
opportunistically but throttled to ≤ once/hour inside `createRoom` (no cron); it never deletes lobby/in_progress.
(3) The SSE `ReadableStream` runs its cleanup from **both** `req.signal` abort **and** the stream's `cancel()`
(idempotent via a `closed` guard). (4) Public unauthenticated endpoints (`join`, `resolve/[code]`) carry a
per-IP sliding-window limiter (module `Map<ip, timestamps[]>`).
**Consequences:** No new infra/deps; all state is per-process (fine for the single-container deploy). If/when
we scale past one container, the globalThis singletons + in-memory rate-limit maps must move to shared storage.

## 2026-07-02 — Per-message NPC streaming contract + per-room turn mutex — Accepted
**Context:** Group-chat streamed `npc_start/npc_chunk/npc_done` events carrying only `characterId`, the
route persisted all NPC replies only after the whole turn's generator finished, and there was no
per-room serialization. Two messages within ~1-2s ran overlapping `manageRoomGroupResponse` generators
whose events interleaved with no way to tell them apart; the client's single streaming slot rendered
mixed A+B text; a mid-turn crash dropped all already-broadcast replies (KI-035). There was also no way
to signal an NPC-level failure (KI-044).
**Decision:** (1) A per-room in-process turn mutex (`lib/realtime/room-lock.ts` `runExclusive`, a
promise-chain hung off `globalThis` to survive HMR) serializes only the NPC generate-and-broadcast
block; the human's own message is posted/broadcast *before* the lock so player lines stay immediate.
(2) Every `npc_*` event carries `turnId` (one per POST) + `messageId` (stable across a responder's
start→chunk→done, reused as the persisted `ChatMessage.id` so the client keys its streaming bubble and
dedups against `/state`). (3) Persist + `npc_done` per NPC as each stream finishes, not at turn end.
(4) New `npc_error{reason:'not_configured'|'failed'}`; failed/partial turns are never persisted, and
`streamNPCGroupResponse` no longer swallows provider errors into a canned line — the caller decides.
The generator yields a tagged `NpcTurnEvent` union and lazy-imports `npc-agent` (which statically pulls
in `@/data/*.json`) so it stays loadable under `node --experimental-strip-types` for offline tests; a
`deps` seam injects fakes for the config/stream in tests.
**Consequences:** The client must support multiple simultaneous streaming bubbles (a `Map<messageId,…>`)
and treat each `npc_start` as followed by exactly one terminal `npc_done|npc_error`. Same-room turns run
strictly one-at-a-time (acceptable — discussion is turn-based); different rooms never block each other.

## 2026-07-02 — Private-chat NPC memory is isolated per (playerId, characterId) — Accepted
**Context:** The private-chat route appended both the player's line and the NPC's reply into the SHARED
`characterMemories[characterId].conversations`, which `formatPersonalMemory` renders into *every*
player's prompt for that NPC. So player A's private line to an NPC leaked into player B's prompt/replies
for that NPC — a player-to-player information leak through the NPC (KI-039), the private-chat analogue
of the KI-001/KI-034 isolation guarantee.
**Decision:** Private turns persist ONLY to the already-isolated `privateChats[`${playerId}:${characterId}`]`
thread (which is what feeds that player's own `conversationHistory` back to the model). The shared
`characterMemories[characterId]` is written solely by PUBLIC group-chat lines. `appendConversation`
gained optional speaker/channel/round labeling (fixes KI-015's hardcoded `round:0`), and shared memory
growth is bounded by `compactMemory` (`lib/agents/npc-memory.ts`) past a threshold.
**Consequences:** An NPC's "memory" is now two-tier: a shared public memory (group chat, clues) plus each
player's private thread supplied per-request — never cross-pollinated. (Since 2026-12-26 tests can load
`room-engine.ts` too, and the helpers for votes and seats live there.)

## 2026-07-02 — Disconnect takeover + host handoff via SSE-refcount presence — Accepted, only answered streams count since 2026-12-27 (ARCHITECTURE, "Who is there")
**Context:** A player who closed their tab left a dead seat; if the host left, the room bricked (only the host
can advance). The prior `Player.connected` was never authoritatively driven. Separately, the projection shipped
the host's real `hostPlayerId` (a seat auth credential) in `PlayerRoomView.room` — a latent KI-034-class leak,
though the client only used `isHost`.
**Decision:** SSE `/events` maintains an in-process **per-(room,player) connection refcount** (`markConnected`/
`markDisconnected`, keyed `roomId::playerId`, hung off `globalThis` for HMR): only the 0↔1 boundary flips
`Player.connected` + stamps **server-only** `disconnectedAt`/`lastSeenAt`, so multi-tab / reconnect overlap never
false-toggles presence. A seat whose human has been disconnected ≥ `SEAT_TAKEOVER_IDLE_MS` (90s) is handed to an
NPC seeded with a fresh `initializeMemory` + the room's **public-clue content only** (never `significance`, never
the departed human's private clues); the host role auto-transfers to the earliest-joined connected human; a
returning human **reclaims** their seat on reconnect. The sweep runs opportunistically inside the group-chat
per-room lock (no cron). The pure selectors (`seatsToTakeOver`/`reassignHost`) and the scenario-aware mutation
(`takeOverSeatAsNpc`) live in `room-engine.ts`.
The projection now ships `hostPublicId` (render id) instead of `hostPlayerId`, and `PublicPlayer.controlledByNpc`;
the npc `CharacterControl` arm carries a server-only `takenOverFromPlayerId` used only for reveal attribution.
**Consequences:** Presence is best-effort (in-process; a multi-container deploy would need shared state). Takeover
NPC memory is intentionally public-only, so a taken-over seat can't voice the departed human's private clues.
`hostPlayerId` never leaves the server again.

## 2026-07-02 — NPC emotion/suspicion is rule-based and strictly server-side — Accepted
**Context:** `CharacterMemory.suspicions`/`emotionalState` (KI-010) were seeded once and only read into the
prompt — the "怀疑度/情绪 drives behavior" design was inert.
**Decision:** Pure, offline-tested helpers (`deriveGroupTurnReaction`/`applyGroupTurnReaction` in
`memory-manager.ts`) detect an accusation (the trigger names the NPC **and** contains an accusation keyword),
bump suspicion toward the accuser — keyed by **character id, never `player.id`** — and flip emotion to a cornered
label, with a one-notch de-escalation ladder on benign turns. The group-chat `case 'done'` handler folds this
into `characterMemories` (guarded so a nudge never bumps suspicion); `npc-base` renders the NPC's own suspicions
(self filtered out) + static cornered-defense guidance into the prompt. These signals **never** get a projection
field, RoomEvent, or client surface — they are NPC-internal LLM input only (a serialize-scan regression test
asserts a seeded emotion/suspicion sentinel never appears in `projectRoomForPlayer`).
**Consequences:** Suspicion reason strings must always be our own generated text (never sourced from another
character's secrets) so a prompt echo can't leak them. Emotion labels are free-text (read verbatim by
`npc-voter`), so any label is safe.

## 2026-07-02 — VOTING is a concurrent defense round; reveal ballots are keyed by character — Accepted
**Context:** VOTING had `allowsChat:false` (no debate), and the reveal exposed only an aggregate tally. A
per-ballot breakdown risked leaking playerIds (human votes are keyed by `playerId`, NPC votes by `npc:<id>`).
**Decision:** Flip `PHASE_CONFIGS.VOTING.allowsChat` to `true` — the single unified gate opens chat + NPC
responses + present-clue during VOTING, so a defense round runs **concurrently** with balloting (votes stay
changeable until the host advances; no separate "argue-then-lock" sub-state — deferred). `buildReveal` adds
`RevealInfo.ballots` keyed strictly by **character**: `npc:<id>` → the character id; a human `playerId` key is
resolved to their character via `assignedCharacterId` / `human` characterControl, and **dropped** if it maps to
nothing — a raw playerId can never enter a ballot (a taken-over seat still resolves via its `assignedCharacterId`).
The staged reveal is pure client-side progressive disclosure (no server pacing / new events).
**Consequences:** Because chat is open in VOTING, present-clue + private-chat are also available there (same gate)
— intended. The ballots isolation guarantee is covered by a dedicated regression test incl. the taken-over-seat case.

## 2026-07-01 — Signed httpOnly cookie is the sole seat-auth credential — Accepted
**Context:** The multiplayer routes trusted a `playerId` supplied in the query string (`?playerId=`),
an `x-player-id` header, or the JSON body, and the `/state` projection shipped every member's real
`playerId` in the roster (`toPublicPlayer` returned `id`). Since `playerId` was *also* the only auth
token, any member could read another's id from the roster and `GET /state?playerId=<other>` to receive
that player's full `yourCharacter` (privateScript, secrets, alibi.truth, isKiller) — one request
revealed the solution (KI-034). `/events` (KI-038) and `/join` (KI-041) had no auth/limit at all.
**Decision:** Seat auth is a signed, httpOnly, per-room cookie `mm_auth_<roomId>` (SameSite=Lax,
Path=/). Token = `playerId.HMAC-SHA256(roomId:playerId)` via `node:crypto.createHmac` (no new deps),
secret from `ROOM_AUTH_SECRET` with a documented dev fallback + one-time `console.warn`. Minted on
**create** and **join** (`withAuthCookie`); every route resolves the acting player via
`getAuthedPlayerId(req, roomId)` and 403s otherwise — query/header/body `playerId` are never trusted
for auth again (closes KI-061's URL-token leak too). The roster projection exposes only a non-secret
`publicId` (render key) + server-set `isSelf`; real `playerId`s never leave the server. `/events`
verifies membership; `/join` dedups via the cookie and rate-limits new seats per IP; a host-only
`/kick` (host = cookie == `hostPlayerId`) clears a ghost lobby seat. Binding both `roomId` and
`playerId` into the MAC means a token can't be replayed across seats or rooms.
**Why cookie, not a bearer body/header token:** httpOnly keeps the token out of JS (XSS can't read it)
and `EventSource` sends it automatically for same-origin `/events`, so no client header plumbing.
**Consequences:** `ROOM_AUTH_SECRET` MUST be set in production or tokens are forgeable via the dev
fallback. Cookies are per-room, so one browser can hold several seats. `Player` gains a `publicId`;
clients key/render off `publicId`/`isSelf` instead of `id`. localStorage `playerId` remains only as UX
bookkeeping ("have I joined this room"), never as an auth credential.
**Changed 2026-12-26:** there is no dev fallback any more. Without `ROOM_AUTH_SECRET` the server makes up a secret once and
keeps it as `seat-secret` next to the database, so nobody has to configure anything to be safe.

## 2026-06-30 — Rebuild to multiplayer rooms + play-as-character — Accepted
**Context:** Product owner wants friends to play together in rooms, each playing one of the cast, with
random character assignment; deploy via Docker Compose on a VPS.
**Decision:** Introduce a `Room` model (top-level, replaces single-player `GameSession`; a 1-human room
== single-player). Random character assignment at start; uncontrolled characters become NPCs; killer may
be human or NPC. Persistence via **SQLite (better-sqlite3)**; realtime via an **in-process EventEmitter
+ SSE** (single container) with a polling fallback. Per-player server-side projection enforces info
isolation.
**Consequences:** This subsumes KI-001 (per-player projection), KI-002 (persistent store), and the
concurrency races (atomic SQLite updates). The old `/api/game/*` + `game-sessions.ts` path will be
cleanly retired at the end (no permanent duplication). Scaling beyond one container later needs
Postgres/Redis + external pub/sub.

## 2026-06-30 — Default LLM = Google Gemini 2.5 Flash (`gemini-2.5-flash`) — Superseded on 2026-12-26
**Context:** Owner wants the free tier. Verified (2026-06): `gemini-2.5-flash` is the stable id and is
free-tier eligible (no card), but limited (~10 RPM / 250 RPD / 250K TPM).
**Decision:** Default provider = google, default model `gemini-2.5-flash`, both env-overridable
(`LLM_PROVIDER`, `GOOGLE_MODEL`, `ANTHROPIC_MODEL`). Anthropic default bumped to `claude-sonnet-4-6`.
**Consequences:** Multiplayer fires many NPC calls/turn — 250 RPD will throttle real sessions. Recommend
`gemini-2.5-flash-lite` (higher free RPM) for busy rooms; documented in `.env.local.example`. Fixes KI-008.

## 2026-06-30 — Self-host via Docker Compose + SQLite volume — Accepted
**Context:** Deploy target is a VPS / own server with docker compose (not Vercel serverless).
**Decision:** `Dockerfile` (node:22 slim, full node_modules so the better-sqlite3 native binding works)
+ `docker-compose.yml` (app + named volume `game-data` at `/app/data`). DB at `DATABASE_PATH`.
`next.config.ts` marks `better-sqlite3` as a server-external package.
**Consequences:** Single long-lived container → in-memory pub/sub and synchronous SQLite are valid.
Not suitable for multi-instance scale-out without revisiting (would need shared pub/sub + DB).

## 2026-06-30 — Harness infrastructure added under `docs/agent/` — Accepted
**Context:** Multiple agents will work on this repo; knowledge was scattered across `AGENTS.md` and
`docs/PROJECT-BRIEF.md` with no record of decisions, pitfalls, or current state.
**Decision:** Add `CLAUDE.md` (entry point) + `docs/agent/{README,ARCHITECTURE,DECISIONS,PITFALLS,
KNOWN-ISSUES,WORKING-MEMORY}.md`. `AGENTS.md` stays as the original spec; `ARCHITECTURE.md` documents
what is *actually built*.
**Consequences:** Future agents onboard from `CLAUDE.md`. Keep these files current or they rot.

## 2026-06-30 — (Discovered) Runtime uses static scenario import, not the validated loader — Superseded on 2026-12-26 (classic mode plays the cases)
**Context:** `lib/scenarios/loader.ts` + `schema.ts` provide async loading + validation, but every
runtime path imports `data/scenarios/storm-mansion.json` directly via `lib/store/game-sessions.ts`.
**Decision (as-built):** Static import wins; the loader is dead code.
**Consequences:** Scenarios are never validated at runtime; adding a scenario file does nothing until
`game-sessions.ts` is edited. Revisit: either route runtime through `loadScenarioById` (validated,
multi-scenario) or delete the loader to remove confusion. See KNOWN-ISSUES.
