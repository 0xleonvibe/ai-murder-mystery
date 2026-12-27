// Detective-mode contract (schema v2). Single source of truth shared by the script pipeline (agy), the
// engine (lib/case-engine), the API routes and the UI. Rules of the game: docs/design/GDD.md.
//
// THREE LAYERS, never mix them up:
//   1. CaseFile   — the authored case, INCLUDING the solution. SERVER-ONLY. Never import case JSON in client code.
//   2. CaseState  — progress of one room. SERVER-ONLY (ids reveal nothing, but it lists hidden progress).
//   3. CaseView   — what a player may see, built field by field by the projection. The only thing the client gets.

import type { GamePhase } from './game';

// ───────────────────────── shared vocabulary ─────────────────────────

/** Opaque id. Prefixes: ch_ sc_ hs_ ev_ ex_ st_ tp_ ct_ dd_ fa_ sd_. Ids must not hint at the plot. */
export type Id = string;

export type ThemeKey = 'tutorial' | 'storm' | 'tang' | 'shanghai';

export const EMOTIONS = ['neutral', 'smile', 'guarded', 'angry', 'sorrow', 'shock', 'broken'] as const;
export type Emotion = (typeof EMOTIONS)[number];

export type Act = 1 | 2;

/** Everything a player can hold and play as a card: evidence, statement, or fact (a proven deduction). */
export type CardKind = 'evidence' | 'statement' | 'fact';

/**
 * Unlock rule over the flat set of `unlocked` ids (evidence, examine points, statements, facts, topics asked,
 * contradictions broken, hotspots inspected, scenes). Empty/omitted = always true. All present keys must hold.
 */
export interface Condition {
  all?: Id[];
  any?: Id[];
  /**
   * Hides content again. Only allowed on topics, reactions and hotspots that give nothing and that no Condition or
   * Gate mentions; everything else must only ever open up, or progress could be lost for good.
   */
  none?: Id[];
  /** Minimum act. Content with `act: 2` additionally requires the interlude to have played. */
  act?: Act;
}

export interface DialogueLine {
  /** Character id, 'narrator', or 'detective'. */
  speaker: Id | 'narrator' | 'detective';
  text: string;
  emotion?: Emotion;
  /**
   * The statement taken down while this line is spoken (it is underlined on screen). Must be one of the same block's
   * `gives.statements`. Omitted = statements are taken down on the block's last line.
   */
  records?: Id;
  /** Never authored: the server adds the recording when it sends the line. */
  voice?: VoiceClip;
}

export interface VoiceClip {
  src: string; // AAC-LC, mono, without silence at the ends
  seconds: number;
}

/** Things handed to the player when something succeeds. Every id must exist in the case. */
export interface Gains {
  evidence?: Id[];
  statements?: Id[];
  scenes?: Id[];
}

// ───────────────────────── 1. CaseFile (authored, server-only) ─────────────────────────

export interface CaseFile {
  schemaVersion: 2;
  id: string; // kebab-case, also the asset folder name
  theme: ThemeKey;
  title: string;
  subtitle: string; // one-line hook, spoiler-free
  era: string;
  place: string;
  difficulty: 1 | 2 | 3;
  estimatedMinutes: number;
  /** Spoiler-free blurb for the case-select screen (60–120 chars). */
  blurb: string;
  /** The same in one sentence of at most 40 characters, for the volume on the shelf. */
  teaser?: string;

  victim: { id: Id; name: string; age: number; title: string; intro: string };
  /** What everybody officially knows when the player arrives. */
  publicFacts: { what: string; when: string; where: string; background: string };
  publicTimeline: { time: string; text: string; at?: number }[]; // `at`: see Statement.at

  assistant: CaseAssistant;
  characters: CaseCharacter[];
  scenes: CaseScene[];
  evidence: Evidence[];
  statements: Statement[];
  topics: Topic[];
  reactions: Reaction[];
  contradictions: Contradiction[];
  deductions: Deduction[];

  prologue: Cutscene;
  interlude?: Cutscene; // absent = single-act case (tutorial)
  /** Ids that must be unlocked before the interlude / before accusing. `need` of `of` is enough. */
  gates: { act1?: Gate; accuse: Gate };

  solution: Solution;
  showdown: Showdown;
  wrongAccusation: Record<Id, DialogueLine[]>; // per innocent suspect: how they answer a false charge
  endings: Record<EndingId, Ending>;
  /** `voice`: see DialogueLine. */
  epilogues: { characterId: Id; text: string; voice?: VoiceClip }[];
  truthReplay: { time: string; text: string; sceneId?: Id; characterIds?: Id[]; voice?: VoiceClip }[];
  /** What the mode in which the players are the suspects needs on top. The tutorial has no such mode. */
  classic?: ClassicPart;
}

export interface Gate {
  of: Id[];
  need: number;
}

export interface CaseAssistant {
  id: Id;
  name: string;
  intro: string;
  /** Shown once each, keyed by tutorial moment. */
  tips: Partial<Record<TipKey, string>>;
  /** Idle banter, sent to the client from the start: must be free of spoilers. */
  banter: string[];
}

export type TipKey =
  | 'first_scene'
  | 'first_evidence'
  | 'first_interview'
  | 'first_statement'
  | 'first_confront'
  | 'first_deduction'
  | 'can_advance'
  | 'can_accuse'
  | 'showdown';

export interface CaseCharacter {
  id: Id;
  name: string;
  age: number;
  gender: 'female' | 'male';
  title: string; // role shown under the name
  intro: string; // public card text
  personality: string;
  speakingStyle: string;
  homeSceneId: Id; // backdrop used when interviewing them
  greeting: DialogueLine[]; // first meeting
  /** Lines used when a free question matches nothing and no LLM is available, or the model fails. 8+. */
  deflections: DialogueLine[];
  /** Said when the player confronts them with a wrong card. 3+. */
  rebuffs: DialogueLine[];
  /** Facts this character may freely mention (safe for the model prompt at any time). */
  knowledge: string[];
  /**
   * What they hide. `behaviour` (how they dodge) is always in the model prompt; `secret` is added ONLY once
   * `revealedWhen` holds — a model cannot leak what it was never told.
   */
  hides: { behaviour: string; secret: string; revealedWhen: Condition }[];

  // Used by the classic play-as-a-suspect mode and the reveal. Server-only until then.
  isCulprit: boolean;
  privateScript: string;
  secrets: string[];
  objectives: { description: string; type: 'primary' | 'secondary'; isSecret: boolean }[];
  alibi: { claimed: string; truth: string };
  relationships: { characterId: Id; publicRelation: string; privateRelation: string }[];
}

// ---- 入局模式, in which the players are the suspects. SERVER-ONLY, except for what lib/scenarios/projection.ts picks. ----

export interface ClassicPart {
  /** As `blurb`, for people who are about to become suspects (50–120 characters). */
  blurb: string;
  /** What is announced when a phase begins. Everybody hears it, so it may not point to anyone. */
  narrations: Record<Exclude<GamePhase, 'LOBBY'>, string>;
  /** Cards that whoever finds them can keep quiet about. All others are there for the whole table to see. */
  pocketable: Id[];
  /**
   * Cards that lie somewhere else than in detective mode, or need other words. Everything that a person hands over there has
   * to be in here, since nobody hands over anything in this mode.
   */
  finds: { cardId: Id; sceneId: Id; act: Act; text: string }[];
  /** What else can be seen at a place and has to be known to solve the case: there, places without a card tell it. */
  sights: { sceneId: Id; act: Act; text: string }[];
  roles: ClassicRole[];
}

export interface ClassicRole {
  characterId: Id;
  /** The first words at the table: who they are, and where they were, in the version for the others. */
  introduction: string;
  /**
   * What they have to say for the asking: about everybody else, the victim, that time and themselves. Nothing that has to be
   * found first. `lie`: the contradiction that ends it, because it says the same as the claim that falls there.
   */
  answers: { about: Id | 'event' | 'self'; text: string; keywords: string[]; lie?: Id }[];
  /** For a stand-in without a language model, in this person's own way of speaking. */
  phrases: Record<ClassicPhrase, string[]>;
  /** What they say once a card has broken one of their claims. From then on the claim is not repeated. */
  retreats: { contradictionId: Id; text: string }[];
  /** Whom they would not accuse in front of the others. */
  spares: Id[];
  /** What they are after, in a form that can be told from the table at the end. */
  goals: ClassicGoal[];
}

/**
 * deny: accused to their face. shrug: asked about a clue that has to do with them. dodge: asked for something they have no
 * answer to. again: in front of something they have said before. done: nothing to add. ask: asks {name} about 「{clue}」.
 * suspect: whom they suspect and why, with both. vote: the reason for a vote without any, with {name}.
 */
export type ClassicPhrase = 'deny' | 'shrug' | 'dodge' | 'again' | 'done' | 'ask' | 'suspect' | 'vote';

export type ClassicGoal = { text: string; points: number } & (
  /** Has voted for the culprit. */
  | { kind: 'vote_right' }
  /** Most of the table accuses somebody else, or nobody. */
  | { kind: 'not_accused' }
  | { kind: 'votes_at_most'; votes: number }
  /** That person is not the one whom most of the table accuses. */
  | { kind: 'other_not_accused'; characterId: Id }
  /** Whether the card lies on the table when the votes are counted. */
  | { kind: 'card_shown' | 'card_hidden'; cardId: Id }
);

export interface CaseScene {
  id: Id;
  name: string;
  act: Act;
  description: string; // read on first visit
  /**
   * Omitted = open from the start of its act, unless some `gives.scenes` names this scene: then it stays locked until
   * it is given. Either way a scene that can be locked needs `lockedHint`.
   */
  unlock?: Condition;
  lockedHint?: string; // shown on the map while visible but locked
  ambience: AmbienceKey;
  hotspots: Hotspot[];
}

export type AmbienceKey =
  | 'blizzard' | 'fireplace' | 'wind_attic' | 'machine_room'
  | 'rain_street' | 'city_night' | 'dance_hall' | 'quiet_room'
  | 'night_insects' | 'temple' | 'market' | 'river'
  | 'train' | 'garden_day';

export interface Hotspot {
  id: Id;
  label: string; // 2–8 chars
  text: string; // what the detective notices
  act?: Act;
  requires?: Condition; // hidden until met
  /** What a touch finds as long as it is hidden, for something that catches the eye: that it is locked, say. At most 40 characters. */
  notYet?: string;
  gives?: Gains;
}

/**
 * Where something is on its picture, in percent: a hotspot in its scene, a detail on its piece of evidence. Produced
 * AFTER the art exists; merged at build time.
 */
export interface HotspotRect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** A point on the thing itself, if the middle of the box is not on it. */
  mark?: { x: number; y: number };
}

export interface Evidence {
  id: Id;
  name: string;
  kind: 'object' | 'document' | 'trace' | 'photo';
  brief: string; // one line on the card
  text: string; // full first-look description
  /** For documents: the readable content, rendered as text (never baked into the art). */
  document?: string;
  examine?: ExaminePoint[];
}

export interface ExaminePoint {
  id: Id;
  label: string;
  text: string;
  gives?: Gains;
}

export interface Statement {
  id: Id;
  characterId: Id;
  text: string; // a falsifiable claim, quotable on its own
  /** Clock time the claim is about, for the timeline tab. */
  time?: string;
  /** Sort key in minutes after 00:00 of day 1. Required when `time` is not plain HH:MM (「亥时三刻」, 「次日清晨」). */
  at?: number;
  truth: 'true' | 'false' | 'partial'; // server-only
  /** Once this contradiction is broken the statement is struck through in the notebook. */
  brokenBy?: Id;
}

export interface Topic {
  id: Id;
  characterId: Id;
  label: string; // button text
  question: string; // what the detective says
  /** Words/phrases that route a typed question here. 4+; no single characters. */
  keywords: string[];
  act?: Act;
  requires?: Condition;
  lines: DialogueLine[];
  gives?: Gains;
}

/**
 * Showing a card without accusing. Of the entries for the same person and card, the first one that is available and
 * not played yet is used. Anything not listed gets an improvised or stock reaction.
 */
export interface Reaction {
  characterId: Id;
  cardId: Id;
  requires?: Condition;
  lines: DialogueLine[];
  gives?: Gains;
}

export interface Contradiction {
  id: Id;
  characterId: Id;
  /** At most one contradiction per statement; alternative cards go into `cardIds`. */
  statementId: Id;
  /** Any one of these cards breaks the statement. */
  cardIds: Id[];
  requires?: Condition;
  lines: DialogueLine[];
  gives?: Gains;
}

export interface Deduction {
  id: Id; // dd_01
  question: string;
  act?: Act;
  requires?: Condition; // when the question appears
  /** Each inner array is one complete, sufficient set of 2–3 card ids. All sets have the same length. */
  proofs: Id[][];
  options: { id: string; text: string; correct: boolean; feedback: string }[]; // exactly 3, one correct
  fact: { id: Id; title: string; text: string }; // fa_01, becomes a card
  hints: [string, string, string]; // gentle → explicit
  /** Core deductions count toward the score and usually toward the accuse gate. */
  core: boolean;
}

export interface CutsceneBeat {
  text: string;
  speaker?: DialogueLine['speaker'];
  emotion?: Emotion;
  /** Backdrop: a scene id, 'keyart', or 'interlude'. Omitted = keep the previous one. */
  backdrop?: Id | 'keyart' | 'interlude' | 'black';
  /** See DialogueLine. */
  voice?: VoiceClip;
}

export interface Cutscene {
  title?: string;
  beats: CutsceneBeat[];
  gives?: Gains;
}

export interface Solution {
  culpritId: Id;
  methods: { id: string; text: string; correct: boolean }[]; // 4 options, one correct
  motives: { id: string; text: string; correct: boolean }[]; // 4 options, one correct
  methodExplained: string;
  motiveExplained: string;
}

export interface ShowdownRound {
  id: Id;
  rebuttal: DialogueLine[]; // the culprit's defence
  prompt: string; // what the player must prove
  cardIds: Id[]; // accepted cards
  success: DialogueLine[];
  miss: DialogueLine[];
}

export interface Showdown {
  intro: DialogueLine[];
  rounds: ShowdownRound[];
  confession: DialogueLine[];
}

export const ENDING_IDS = ['perfect', 'solved', 'wrong', 'cold'] as const;
export type EndingId = (typeof ENDING_IDS)[number];

export interface Ending {
  title: string;
  paragraphs: string[];
}

// ───────────────────────── 2. CaseState (server-only progress) ─────────────────────────

export type CaseStage =
  | 'briefing' // lobby
  | 'prologue'
  | 'act1'
  | 'interlude'
  | 'act2'
  | 'accusation'
  | 'showdown'
  | 'epilogue';

export interface ThreadEntry {
  id: string;
  /** Who produced the line: a character id, 'detective' or 'narrator'. */
  speaker: DialogueLine['speaker'];
  text: string;
  emotion?: Emotion;
  /** publicId of the human who asked (co-op). */
  byPublicId?: string;
  /** Cards shown or gained with this line, for inline chips. */
  cardIds?: Id[];
  /** Improvised reply to a free question: colour, never testimony. The UI marks it. */
  improvised?: true;
  /** See DialogueLine. */
  voice?: VoiceClip;
  at: number;
}

export interface CaseLogEntry {
  id: string;
  kind: 'gain' | 'break' | 'link' | 'deduce' | 'hint' | 'stage' | 'miss' | 'join';
  text: string; // public-safe, already phrased for the feed
  /** 'hint': what it takes off the score. */
  cost?: number;
  cardIds?: Id[];
  byPublicId?: string;
  at: number;
}

export interface CaseState {
  stage: CaseStage;
  /**
   * Flat progress set: ev_ ex_ st_ fa_ tp_ ct_ hs_ ids, sc_ ids of scenes entered, ch_ ids of suspects met, and
   * `open:sc_*` for scenes handed out by `gives.scenes` but not entered yet.
   */
  unlocked: Id[];
  /** The cards that settled a question. One without its fact still waits for the player to pick the explanation. */
  proofs: Record<Id, Id[]>;
  /** Broken statement → the card it was broken with. */
  breaks?: Record<Id, Id>;
  /** Wrong guesses already charged, near misses, people wrongly accused, and reactions already played, so that repeating them changes nothing (R19). */
  tried: string[];
  tipsShown: TipKey[];
  threads: Record<Id, ThreadEntry[]>;
  log: CaseLogEntry[];
  /** 0–5. Wrong confrontations cost 1, breakthroughs restore 1. At 0, confronting is blocked until a new gain or a hint. */
  credibility: number;
  counters: { misses: number; deductionMisses: number; hints: number; showdownMisses: number; freeQuestions: number };
  hintLevels: Record<string, number>;
  accusation?: { culpritId: Id; methodId: string; motiveId: string; byPublicId: string };
  showdownRound: number;
  ending?: EndingId;
  /** Failed endings keep the solution hidden until the players choose to see it. */
  truthRevealed: boolean;
  retries: number;
  /** Milliseconds spent on the case, and when they were last added up. Missing in a game that began before this was counted. */
  clock?: { worked: number; at: number };
}

// ───────────────────────── 3. CaseView (client-safe projection) ─────────────────────────

/** A game that this browser has a seat in, and how far it has come. `finished`: the players know the truth. */
export type SeatedGame = { roomId: string; code: string; updatedAt: number; finished: boolean } & (
  | { mode: 'detective'; stage: CaseStage; rank?: ScoreView['rank'] }
  | { mode: 'classic'; phase: GamePhase; phaseSequence: GamePhase[] }
);

/** Public catalogue card for the home screen. No secrets. */
export interface CaseCard {
  id: string;
  theme: ThemeKey;
  title: string;
  subtitle: string;
  blurb: string;
  teaser: string;
  era: string;
  place: string;
  difficulty: 1 | 2 | 3;
  estimatedMinutes: number;
  /** Pictures are absent while a case has no art yet; screens need a plain fallback. */
  keyart?: ImageAsset;
  suspects: { id: Id; name: string; title: string; portrait?: ImageAsset }[];
  isTutorial: boolean;
  /** No case, but a single game with a script that somebody has brought along. `id` is that of its room. */
  loose?: true;
  /** What this browser has played of it, found through its seat cookies, the newest first. Never derived from localStorage. */
  games?: SeatedGame[];
  bestRank?: ScoreView['rank'];
}

export interface CardView {
  id: Id;
  kind: CardKind;
  title: string;
  brief: string;
  /** For statements: whose words. */
  characterId?: Id;
  time?: string;
  at?: number;
  /** Statement already disproved, and the card that did it. */
  broken?: boolean;
  brokenWith?: Id;
}

export interface EvidenceView extends CardView {
  kind: 'evidence';
  category: Evidence['kind'];
  text: string;
  document?: string;
  /** `at`: its middle and its size on the picture, in percent; missing if it is not to be seen there. `text` only once examined. */
  points: { id: Id; label: string; at?: { x: number; y: number; w: number; h: number }; text?: string }[];
}

export interface HotspotView {
  id: Id;
  label: string;
  rect: HotspotRect;
  done: boolean;
  /** The evidence that came from here, once it was searched. Missing when there was none. */
  gave?: Id[];
}

export interface SceneView {
  id: Id;
  name: string;
  description?: string; // only once entered
  locked: boolean;
  lockedHint?: string;
  visited: boolean;
  ambience: AmbienceKey;
  hotspots: HotspotView[]; // [] until entered
  /**
   * Where something catches the eye that cannot be examined yet, and what to say about it. One that opens moves to
   * `hotspots`. Tells nothing else, and counts for nothing. [] until entered.
   */
  notYet: { id: Id; rect: HotspotRect; text: string }[];
  /** True when nothing new is left here right now. */
  exhausted: boolean;
}

export interface TopicView {
  id: Id;
  label: string;
  question: string; // the detective's own words when it is chosen
  done: boolean;
  isNew: boolean; // unlocked after the first conversation and not asked yet
}

export interface SuspectView {
  id: Id;
  name: string;
  age: number;
  gender: 'female' | 'male';
  title: string;
  intro: string;
  homeSceneId: Id;
  met: boolean;
  /** Lies already broken. Never send a total or a remainder: the culprit has the most. */
  cracks: number;
  mood: Emotion; // resting sprite between lines
  topics: TopicView[];
  thread: ThreadEntry[];
  /** Cards that were put in front of them. */
  shown: Id[];
  /** Cards that were held against their words without a result. */
  tried: TriedPair[];
}

export interface TriedPair {
  statementId: Id;
  cardId: Id;
  /** The right idea with something still missing: worth another try later, and free. */
  near?: true;
}

/** What the assistant has said about something so far. */
export interface HintView {
  said: string[]; // from vague to exact
  /** What the next sentence takes off the score, often 0. Missing when there is no point in asking again. */
  price?: number;
}

export interface DeductionView {
  id: Id;
  question: string;
  slots: number; // how many cards the proof needs
  status: 'open' | 'linked' | 'solved';
  proof?: Id[]; // the cards that were linked, once they are
  /** Only when linked. The ids are made up for this room, and the order goes by them. `wrong` says why, once somebody has picked it. */
  options?: { id: string; text: string; wrong?: string }[];
  fact?: { id: Id; title: string; text: string }; // only when solved
  core: boolean;
  hint?: HintView; // until it is solved
}

export interface ShowdownView {
  opponentId: Id;
  roundId: Id; // send it back with `refute`
  round: number; // 1-based
  totalRounds: number;
  rebuttal: DialogueLine[];
  prompt: string;
  misses: number;
  lives: number; // misses allowed before the case goes cold
  /**
   * What was said before this rebuttal: the opening, and what every torn rebuttal brought out. Whoever acted has these
   * lines in the outcome, the partners read them here.
   */
  said: DialogueLine[];
}

export interface ScoreView {
  total: number; // 0–100
  rank: 'S' | 'A' | 'B' | 'C';
  /**
   * Why the rank is lower than the total deserves: somebody else was accused first, the players had to go back for
   * another reason, or they looked at the truth without having won.
   */
  cap?: 'misjudged' | 'retried' | 'revealed';
  /** `reason`: what it lacks. Missing where it has its full `max`. */
  parts: { label: string; got: number; max: number; reason?: string }[];
}

export interface EpilogueView {
  ending: EndingId;
  title: string;
  paragraphs: string[];
  accusedId: Id | null;
  /** What the accused said when wrongly charged (ending 'wrong' only). */
  wrongLines?: DialogueLine[];
  /** What the last card and the confession brought out, once the confrontation was won. See `ShowdownView.said`. */
  said?: DialogueLine[];
  /** Milliseconds spent on the case. Missing if it was begun before this was counted. */
  worked?: number;
  /** Missing while a failed ending still hides the solution. That is also as long as `retry` and `reveal` are possible. */
  truth?: {
    culpritId: Id;
    method: string;
    motive: string;
    replay: CaseFile['truthReplay'];
    epilogues: CaseFile['epilogues'];
    missed: { id: Id; title: string; where: string }[]; // evidence never found
    score: ScoreView;
  };
}

export type CutsceneView = Omit<Cutscene, 'gives'>;

export interface DetectiveView {
  publicId: string;
  name: string;
  isHost: boolean;
  isSelf: boolean;
  connected: boolean;
}

export interface CaseView {
  roomId: string;
  code: string;
  mode: 'detective';
  /** Grows with every change of the room. Clients drop a view older than the one they show. */
  rev: number;
  stage: CaseStage;
  act: Act;
  case: Pick<
    CaseFile,
    'id' | 'theme' | 'title' | 'subtitle' | 'era' | 'place' | 'victim' | 'publicFacts' | 'publicTimeline'
  > & { assistant: { id: Id; name: string; intro: string; banter: string[] } };
  /** Only pictures the player has earned: opened scenes, held evidence, the reached ending. */
  assets: CaseAssets | null;
  detectives: DetectiveView[];
  /** After the end: who has opened the next game already, for those who can follow. */
  nextGameBy?: string;
  scenes: SceneView[];
  suspects: SuspectView[];
  evidence: EvidenceView[];
  statements: CardView[];
  facts: CardView[];
  deductions: DeductionView[];
  credibility: number;
  /** What was found so far. Whole-case totals stay on the server until the truth is out. */
  progress: {
    contradictions: number;
    /** Coarse on purpose: exact steps would show which finds matter. 1 = open. */
    gate: 0 | 0.25 | 0.5 | 0.75 | 1;
  };
  canAdvance: boolean; // the gate of the current stage is met
  /** Where `advance` leads. Missing where it does nothing. A case without a second act goes from act1 to the accusation. */
  nextStage?: CaseStage;
  /** About what to do next. Investigation only. */
  hint?: HintView;
  /** How often anybody has paid for one. */
  hintsUsed: number;
  /** The tips so far, in the order they came. Each was played once, to whoever got there first. */
  tips: string[];
  cutscene?: CutsceneView; // prologue / interlude stages only
  /** The ones that are over, to be watched again. */
  pastCutscenes: ({ stage: 'prologue' | 'interlude' } & CutsceneView)[];
  /** Stage 'accusation' only. Methods and motives have made-up ids, like the options of a deduction. */
  accusationForm?: {
    /** `rejected`: these players have accused them before, and were wrong. */
    suspects: { id: Id; name: string; rejected?: true }[];
    methods: { id: string; text: string }[];
    motives: { id: string; text: string }[];
  };
  showdown?: ShowdownView;
  epilogue?: EpilogueView;
  log: CaseLogEntry[]; // last 50
  llm: 'live' | 'offline'; // offline = free questions answered from authored lines only
}

// ───────────────────────── actions (POST /api/room/:id/case) ─────────────────────────

export interface CaseRequest {
  /**
   * 16–40 random characters. A resend after a lost reply reuses it: the server answers with the FIRST outcome again
   * (so a hint or a breakthrough scene is never lost) and applies nothing twice.
   */
  requestId: string;
  action: CaseAction;
}

export type CaseAction =
  | { type: 'begin' } // host: briefing → prologue
  /** prologue→act1, act1→interlude, interlude→act2, act2/act1→accusation. `from` = the stage on the player's screen. */
  | { type: 'advance'; from: CaseStage }
  | { type: 'visit'; sceneId: Id }
  | { type: 'inspect'; hotspotId: Id }
  | { type: 'examine'; pointId: Id }
  | { type: 'meet'; characterId: Id }
  | { type: 'ask'; topicId: Id }
  | { type: 'show'; characterId: Id; cardId: Id }
  | { type: 'confront'; characterId: Id; statementId: Id; cardId: Id }
  | { type: 'link'; deductionId: Id; cardIds: Id[] }
  | { type: 'conclude'; deductionId: Id; optionId: string }
  | { type: 'hint'; about?: Id } // deduction id, or omitted for "what next?"
  | { type: 'accuse'; culpritId: Id; methodId: string; motiveId: string }
  | { type: 'withdraw' } // accusation → back to investigating
  | { type: 'refute'; roundId: Id; cardId: Id }
  | { type: 'retry' } // after a failed ending: back to investigating, score capped
  | { type: 'reveal' }; // after a failed ending: give up and see the truth

export interface ActionOutcome {
  /** 'miss' = legal but wrong guess; 'noop' = already done. Illegal actions are HTTP 4xx instead. */
  result: 'ok' | 'miss' | 'noop';
  lines: DialogueLine[];
  gained: CardView[]; // newly added cards, for the pick-up animation
  unlockedScenes: { id: Id; name: string }[];
  effect?: 'breakthrough' | 'linked' | 'solved' | 'refuted' | 'stage' | 'credibility_lost' | 'hint';
  /** `link` misses: how many of the chosen cards belong to the closest proof. */
  hits?: number;
  /** Shown after the lines. */
  tip?: Tip;
}

/** What the assistant says when something comes up for the first time. Every case has its own words for it, but the same keys. */
export interface Tip {
  key: TipKey;
  text: string;
}

export interface ActionResponse {
  outcome: ActionOutcome;
  view: CaseView;
}

/** Unknown and not-yet-unlocked ids both answer `not_available`, so that probing ids reveals nothing. */
export interface ActionError {
  error: string; // Chinese, user-facing
  code:
    | 'unauthenticated' | 'not_found' | 'bad_request' | 'wrong_stage' | 'not_available'
    | 'host_only' | 'no_credibility' | 'gate_closed' | 'wrong_mode' | 'removed' | 'rate_limited' | 'internal';
}

// ───────────────────────── free questions (POST /api/room/:id/case/ask → SSE) ─────────────────────────

export interface AskRequest {
  requestId: string;
  characterId: Id;
  text: string; // ≤ 200 chars; may be empty when a card is shown
  /** Showing a card that has no authored reaction: the model improvises one. */
  cardId?: Id;
}

/**
 * Order: `authored` | (`emotion` | `delta`)* `done` [`authored`] | `error`. `done.entry.text` replaces everything
 * streamed so far (a failed stream ends in an authored deflection). An `authored` event after `done` means the model
 * recognised a topic the player was really asking about.
 */
export type AskEvent =
  /** The question matched an authored topic: play these lines, nothing is improvised. */
  | { type: 'authored'; topicId: Id; response: ActionResponse }
  | { type: 'emotion'; emotion: Emotion }
  | { type: 'delta'; text: string }
  | { type: 'done'; entry: ThreadEntry; view: CaseView }
  | { type: 'error'; message: string };

// ───────────────────────── assets ─────────────────────────

/**
 * Generated by scripts/assets as data/assets/<caseId>.json. The full manifest is SERVER-ONLY; clients get the filtered
 * copy in `CaseView.assets`. File names are content hashes, so ids cannot be turned into picture addresses.
 */
export interface CaseAssets {
  caseId: string;
  keyart: ImageAsset;
  interlude?: ImageAsset;
  scenes: Record<Id, ImageAsset>;
  /** characterId → emotion → sprite. `neutral` is always present; missing emotions fall back to it. */
  sprites: Record<Id, Partial<Record<Emotion, ImageAsset>>>;
  evidence: Record<Id, ImageAsset>;
  endings: Partial<Record<EndingId, ImageAsset>>;
  victim?: ImageAsset;
}

export interface ImageAsset {
  src: string;
  /** Half-size version for small screens and thumbnails. */
  sm?: string;
  /** Scenes and the key art: 320 px wide, blurred at build time, the backdrop behind portraits and papers (never use a CSS blur). */
  blur?: string;
  /** Scenes and key art: horizontal centre of interest in percent, where a portrait screen starts looking. */
  focusX?: number;
  w: number;
  h: number;
  /** Tiny blurred placeholder (data URI) or a CSS colour. */
  placeholder?: string;
  /** Vertical centre of the face in percent, for portrait crops. Sprites only. */
  faceY?: number;
}

export type MusicCue = 'title' | 'explore' | 'interview' | 'tension' | 'deduce' | 'showdown' | 'truth';

export interface AudioAsset {
  src: string; // AAC-LC in MP4 with major brand mp42 (WebKit 320198), decoded with Web Audio
  seconds: number;
  /** Loop points in seconds, both inside the file; omitted = one-shot. */
  loop?: [number, number];
  gainDb?: number;
}

/** Added to the room event stream (/events) for detective rooms. Sent on every change; carries no content. */
export interface CaseChangedEvent {
  type: 'case_changed';
  rev: number;
  byPublicId: string;
  kind: CaseLogEntry['kind'] | 'talk';
}

/** Heartbeat of the same stream in both modes, every 20 s. A higher `rev` than the one on screen means: fetch the state. */
export interface CasePingEvent {
  type: 'ping';
  rev: number;
}
