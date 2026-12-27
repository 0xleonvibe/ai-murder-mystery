// Game Types - AI Murder Mystery
// Based on PROJECT-BRIEF.md specifications

import type { ActionOutcome, CaseState, ClassicGoal, ClassicPhrase, Id, ImageAsset, ThemeKey, ThreadEntry } from './case';

// ============ SCENARIO TYPES ============

/** A case of this server, or a script that a host has brought along. */
export interface Scenario {
  id: string;
  /** Materials and music. A script that a host has brought along may leave it open. */
  theme?: ThemeKey;
  title: string;
  description: string;
  playerCount: { min: number; max: number };
  difficulty: 'easy' | 'medium' | 'hard';
  estimatedDuration: number; // minutes

  setting: ScenarioSetting;
  case: CaseInfo;
  characters: Character[];
  locations: InvestigationLocation[];
  timeline: TimelineEvent[];

  /** What is announced when a phase begins. The phases that are missing get general words, see PHASE_NARRATIONS. */
  narrations?: Partial<Record<GamePhase, string>>;
  /** In minutes. Without it `estimatedDuration` is divided up, see minutesOf. */
  phaseDurations?: Partial<Record<GamePhase, number>>;
}

export interface ScenarioSetting {
  era: string;
  location: string;
  atmosphere: string;
  backgroundStory: string;
  picture?: ImageAsset;
}

export interface CaseInfo {
  victim: string;
  /** What has happened, as far as everybody knows. */
  causeOfDeath: string;
  timeOfDeath: string;
  crimeScene: string;
  truth: string; // GM only
  murderMethod: string;
  motive: string;
}

// ============ CHARACTER TYPES ============

export interface Character {
  id: string;
  name: string;
  age: number;
  occupation: string;
  personality: string;
  speakingStyle: string;
  /** A standing figure, cut out. */
  portrait?: ImageAsset;

  publicInfo: string;
  privateScript: string;
  isKiller: boolean;

  relationships: CharacterRelationship[];
  /** What the character wants, in the words of the story. Nobody can tell from them who has done well, see `goals`. */
  objectives: CharacterObjective[];
  alibi: CharacterAlibi;
  secrets: string[];

  // ---- What the character has to say. Players only get it from their own script, and in the form of `Testimony`. ----
  /** The first words at the table: who they are, and where they were. */
  introduction?: string;
  /** What they know and may tell. Written about them, not by them. */
  knowledge?: string[];
  /** What they say when they are asked. Whoever brings a script along may write `testimony` instead. */
  lines?: PreparedLine[];
  testimony?: CharacterTestimony;
  /** How they talk around it. Without these, an NPC has phrases that fit anybody. */
  phrases?: Record<ClassicPhrase, string[]>;
  /** Whom they would not accuse in front of the others. */
  spares?: string[];
  /** What they are after, as far as the votes and the table can tell. Without these, there are three that fit anybody. */
  goals?: ClassicGoal[];
}

export interface CharacterTestimony {
  /** True, and no secret. */
  open: string[];
  /** The version for the others, not quite true. */
  claimed: string[];
  /** Said only after the lie has been exposed. */
  admitted: string[];
}

/** Something that a character says in their own words to anybody who asks. */
export interface PreparedLine {
  /** What other lines call it. */
  id?: string;
  text: string;
  /** From which clue round on, as with a clue. */
  availableInRound: number;
  /** The clues that have to be known before it makes sense. */
  needs: string[];
  /** Words of the questions that it answers. */
  keywords: string[];
  /** Whom or what it is about: the id of a character, `victim`, `event` or `self`. All but the last also come up unasked. */
  about?: string;
  /** The version for the others, not quite true. */
  isClaim?: boolean;
  /** What disproves a claim: clues on the table, and lines that others have said, by their ids. Any of the lists will do. */
  brokenBy?: string[][];
  /** What the character says then. The claim itself is never heard again. */
  retreat?: string;
  /** The claim that has to be broken before this comes out. */
  after?: string;
}

/** What a character can say by now, for whoever plays it. Which clue breaks a claim is for the player to find out. */
export interface Testimony {
  introduction?: string;
  knowledge: string[];
  open: string[];
  /** What only makes sense once these clues are there, by their names. Until the player knows of them it is not in here. */
  later: { text: string; clues: string[] }[];
  /** What falls together stands together, with what is said then. */
  claimed: { texts: string[]; retreat?: string }[];
  admitted: string[];
}

/** A character as its player reads it, and at the end everybody. Made by toScript, see lib/scenarios/reveal.ts. */
export interface CharacterScript
  extends Omit<Character, 'introduction' | 'knowledge' | 'lines' | 'testimony' | 'phrases' | 'spares' | 'goals'> {
  testimony: Testimony;
  goals: { text: string; points: number }[];
}

export interface CharacterRelationship {
  characterId: string;
  publicRelation: string;
  privateRelation: string;
}

export interface CharacterObjective {
  description: string;
  type: 'primary' | 'secondary';
  isSecret: boolean;
}

export interface CharacterAlibi {
  claimed: string;
  truth: string;
}

// ============ MEMORY TYPES ============

/** What an NPC keeps in mind. SERVER-ONLY. Whom it suspects can be told from the table, see lib/game-engine/suspicion.ts. */
export interface CharacterMemory {
  characterId: string;
  conversations: ConversationSummary[];
}

/** Something that an NPC remembers from the table. */
export interface ConversationSummary {
  /** What was said, or what the model has made of earlier entries. In old rooms the speaker is part of it. */
  summary: string;
  /** The character who said it. */
  speaker?: string;
  /** Said by a player, who can type anything: only a quotation of it goes into a prompt. */
  byPlayer?: boolean;
}


// ============ CLUE TYPES ============

export interface Clue {
  id: string;
  content: string;
  type: 'public' | 'private';
  significance: string;
  availableInRound: number;
  /** The clue that leads to it, or all of those that do. */
  prerequisite?: string | string[];
  picture?: ImageAsset;
  foundBy?: string;
  foundAt?: string;
}

export interface InvestigationLocation {
  id: string;
  name: string;
  description: string;
  picture?: ImageAsset;
  clues: Clue[];
}

// ============ PHASE TYPES ============

export type GamePhase =
  | 'LOBBY'
  | 'READING'
  | 'INTRO'
  | 'DISCUSSION_1'
  | 'INVESTIGATION_1'
  | 'DISCUSSION_2'
  | 'INVESTIGATION_2'
  | 'FINAL_DISCUSSION'
  | 'VOTING'
  | 'REVEAL';

export interface TimelineEvent {
  time: string;
  event: string;
  involvedCharacters: string[];
  isPublicKnowledge: boolean;
}

// ============ GAME STATE TYPES ============

export interface ChatMessage {
  id: string;
  role: 'player' | 'npc' | 'gm' | 'system';
  characterId?: string;
  /** Which player has written it, or found what a note is about. SERVER-ONLY, like everything that contains the id of a player. */
  playerId?: string;
  /** The same for the players, see toPublicMessage. */
  authorPublicId?: string;
  content: string;
  /**
   * What a system message is about: a clue for everybody that was found (`place`) or shown (`by`), or a note that somebody
   * has found something (`place`). Without a kind, it is told by whoever runs the game.
   */
  kind?: 'found' | 'shown' | 'note';
  /** The clue that this message lays on the table. */
  clueId?: string;
  /** The name of a place. */
  place?: string;
  /** The public id of a player. */
  by?: string;
  timestamp: number;
}

/** A message on its way out of the server, which only toPublicMessage makes out of one that a player has written. */
export type PublicMessage = Omit<ChatMessage, 'playerId'> & { playerId?: never };

// ============ ROOM / MULTIPLAYER TYPES ============

/** 'detective' = types/case.ts, everybody investigates together. 'classic' = everybody plays a suspect. */
export type RoomMode = 'detective' | 'classic';

export type RoomStatus = 'lobby' | 'in_progress' | 'finished';

/**
 * What the characters can do that nobody plays. talk: answer whatever they are asked. lines: say what they have prepared.
 * vote: say who they are, and vote.
 */
export type StandIns = 'talk' | 'lines' | 'vote';

export type CharacterControl =
  | { kind: 'human'; playerId: string }
  // When a disconnected human's seat is taken over by an NPC (D2), we remember whose seat it was so
  // the reveal can still attribute the character to the original human. `takenOverFromPlayerId` is a
  // real (secret) playerId — it is SERVER-ONLY and is only ever mapped to a name inside buildReveal.
  | { kind: 'npc'; takenOverFromPlayerId?: string };

export interface Player {
  // Secret auth credential (server-only): whoever presents a token bound to this id acts as this
  // player. NEVER project another player's `id` to a client — use `publicId` for rendering.
  id: string;
  // Non-secret, stable id used purely for client-side rendering/keys. Safe to expose to everyone.
  publicId: string;
  name: string;
  isHost: boolean;
  assignedCharacterId?: string;
  connected: boolean;
  joinedAt: number;
  // D2 presence (SERVER-ONLY — never projected to any client): when the player's LAST SSE stream
  // closed (undefined = currently connected), and when they were last seen. Used to drive idle-based
  // seat takeover + host handoff. Projection strips these; clients only see `connected` + `publicId`.
  disconnectedAt?: number;
  lastSeenAt?: number;
  /** Detective mode: has done something in the game. SERVER-ONLY, see `rosterOf`. */
  hasActed?: boolean;
}

export interface Room {
  id: string;
  code: string; // short shareable join code
  scenarioId: string;
  // F2-tail (UGC): the full imported custom scenario, INCLUDING secrets (case.truth, isKiller,
  // privateScript, clue.significance, …). SERVER-ONLY — resolved via getRoomScenario and projected
  // per-player like any scenario; it MUST NEVER appear in a projection/SSE payload. Undefined for
  // built-in rooms (they resolve through getScenarioById on scenarioId).
  customScenario?: Scenario;
  status: RoomStatus;
  currentPhase: GamePhase;
  round: number;
  // F4: the ordered phase walk this room follows (stamped at createRoom from the selected flow).
  // Optional for backward-compat with rooms persisted before F4; read sites fall back to FLOWS.standard.
  phaseSequence?: GamePhase[];
  // F4-d: opt-in deadline-based auto-advance (async / no-host-stall play). Set at createRoom (default
  // false). When true, each phase entry stamps `phaseDeadline`; any member may auto-advance past it.
  autoAdvance?: boolean;
  // F4-d: epoch ms — the wall-clock time the CURRENT phase may auto-advance. A persisted timestamp (no
  // server timer): survives restarts, and any client / poll path triggers the advance once it passes.
  // Absent when auto-advance is off or the phase has no duration (or is terminal REVEAL). PUBLIC.
  phaseDeadline?: number;
  hostPlayerId: string;
  /** Who opened the room. Gets the host role back on return after somebody else stood in. Absent in old rooms. */
  ownerPlayerId?: string;

  players: Player[];
  /** Whom the host has sent away, see lib/room/seats.ts. SERVER-ONLY. */
  removedPlayerIds?: string[];
  /** Where the players go on together after the end, and the seats they have there by those they have here, see lib/room/again.ts. SERVER-ONLY. */
  again?: { roomId: string; seats: Record<string, string> };
  // Who controls each character once the game starts (random assignment).
  characterControl: Record<string, CharacterControl>;
  // Memory for NPC-controlled characters only (humans drive their own).
  characterMemories: Record<string, CharacterMemory>;

  // Per-player private notebook of discovered private clues (keyed by playerId).
  discoveredClues: Record<string, Clue[]>;
  // Public clues visible to everyone.
  publicClues: Clue[];

  groupChatHistory: ChatMessage[];
  // Private 1:1 threads, keyed by `${playerId}:${characterId}`.
  privateChats: Record<string, ChatMessage[]>;

  // playerId -> accused characterId
  votes: Record<string, string>;
  /** Why the NPCs have voted as they did, by character. SERVER-ONLY until the reveal. */
  voteReasons?: Record<string, string>;
  // The places that a player has searched in a phase, keyed `${playerId}:${phase}`, one entry for every search;
  // searchesEach() says how many there are. Absent as long as nobody has searched.
  searches?: Record<string, string[]>;
  // How many tie-triggered revotes have already been granted this game (C9 / KI-043). Capped at 1 so a
  // persistent tie eventually resolves to REVEAL (killer escapes) instead of looping forever.
  voteRevoteCount?: number;
  /** After a tie: the characters with the most votes. Everybody votes once more, for one of these. */
  runoff?: string[];

  // ---- Detective mode. Everything here is SERVER-ONLY except `mode`; clients get a CaseView instead. ----
  /** Absent = 'classic' (rooms from before detective mode). `scenarioId` holds the case id in both modes. */
  mode?: RoomMode;
  caseState?: CaseState;
  /** Grows by one with every stored change, see changeRoom. */
  rev?: number;
  /** Answers to the latest requests, so that a resend is answered again instead of applied again. */
  caseReplies?: CaseReply[];

  createdAt: number;
  updatedAt: number;
}

export interface CaseReply {
  requestId: string;
  playerId: string;
  outcome?: ActionOutcome;
  /** `ask` only: the topic behind `outcome`. A free question is answered with it when it hits an authored topic. */
  topicId?: Id;
  /** Free questions only: the improvised answer. */
  entry?: ThreadEntry;
}

// ---- Public projections (safe to send to clients pre-reveal) ----

/** Without personality and way of speaking: those are notes for whoever plays the part, and may give something away. */
export interface CharacterPublic {
  id: string;
  name: string;
  age: number;
  occupation: string;
  portrait?: ImageAsset;
  publicInfo: string;
  publicRelations: { characterId: string; publicRelation: string }[];
}

export interface LocationPublic {
  id: string;
  name: string;
  description: string;
  picture?: ImageAsset;
}

// Clue as shown to a player: GM-only `significance` and round metadata are stripped (KI-006).
export interface ClueView {
  id: string;
  content: string;
  type: 'public' | 'private';
  picture?: ImageAsset;
  foundAt?: string; // human-readable location name
}

export interface ScenarioPublic {
  id: string;
  theme?: ThemeKey;
  title: string;
  description: string;
  playerCount: { min: number; max: number };
  difficulty: Scenario['difficulty'];
  estimatedDuration: number;
  setting: ScenarioSetting;
  case: {
    victim: string;
    causeOfDeath: string;
    timeOfDeath: string;
    crimeScene: string;
  };
  characters: CharacterPublic[];
  locations: LocationPublic[];
  /** One clue may lead to another: a place that has been searched can have more to show later in the same round. */
  cluesLeadOn: boolean;
  timeline: TimelineEvent[]; // public-knowledge events only
  // F4-c: per-phase suggested duration in minutes (display only). Public — not secret.
  phaseDurations?: Partial<Record<GamePhase, number>>;
}

export interface PublicPlayer {
  // Non-secret render id. This is NOT the auth `playerId` of anyone (KI-034): shipping real player
  // ids let any member impersonate another and read their solution via /state.
  publicId: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  assignedCharacterId?: string; // character *identity* is public once assigned; secrets are not
  // True when this seat is currently NPC-controlled (either never assigned to a human, or a
  // disconnected human's seat that was taken over). Public-safe: reveals only that the AI drives it.
  controlledByNpc: boolean;
  isSelf: boolean; // server-set: true only for the requesting (cookie-authenticated) player
}

// One scored win-condition for a character at REVEAL. Reveal-only + isolation-safe: computed purely
// from already-revealed tally/ballots (see buildReveal), never from private script data.
export interface ObjectiveScore {
  text: string;
  achieved: boolean;
  points: number;
}

// A per-character scorecard, one per scenario character. Reveal-only + isolation-safe.
export interface ScoreCard {
  characterId: string;
  playerName: string | null;   // reuse the cast attribution (null = AI seat)
  isKiller: boolean;
  objectives: ObjectiveScore[];
  total: number;               // sum of `points` for achieved objectives
}

export interface Ballot {
  voterCharacterId: string;
  accusedCharacterId: string;
  reason?: string;
}

export interface RevealInfo {
  truth: string;
  murderMethod: string;
  motive: string;
  killerCharacterId: string;
  characters: CharacterScript[]; // full cast incl. private data — only sent at REVEAL
  cast: { characterId: string; playerName: string | null }[]; // who played whom (null = NPC)
  tally: { characterId: string; votes: number }[];
  /** Who voted for whom, by character. An NPC gives a reason. */
  ballots: Ballot[];
  accusedCharacterId: string | null; // most-voted character (null if no votes / tie)
  groupCorrect: boolean; // did the group's majority accuse the killer
  youWereKiller: boolean; // did the requesting player play the killer
  // Faction outcome for the requesting player: the killer wins by ESCAPING (group wrong); everyone
  // else wins by catching the killer (group correct). See buildReveal for the truth table.
  outcome: 'win' | 'loss';
  // Machine-checkable objectives scoreboard (F3). Reveal-only + isolation-safe: derived purely from the
  // already-revealed tally/ballots/accused, never from private per-character data. One card per character.
  scoreboard: ScoreCard[];
}

// What a single player is allowed to see.
export interface PlayerRoomView {
  room: {
    id: string;
    code: string;
    /** Grows with every change, see CasePingEvent. */
    rev: number;
    status: RoomStatus;
    currentPhase: GamePhase;
    round: number;
    // F4-b: the room's ordered phase walk (public game structure — which phases, in what order — NOT a
    // secret). Lets the client render the right number of steps for quick vs standard flows.
    phaseSequence: GamePhase[];
    // F4-d: whether this room auto-advances phases on a deadline (public — a countdown is not secret),
    // and the epoch-ms deadline for the CURRENT phase (absent when off / no duration / terminal REVEAL).
    autoAdvance?: boolean;
    phaseDeadline?: number;
    /** Who has opened the next game already, for those who can follow. */
    nextGameBy?: string;
    // Non-secret render id of the host (KI-034): shipping the host's real `hostPlayerId` here leaked a
    // seat auth credential to every member. Clients identify the host via `you.isHost` / `player.isHost`.
    hostPublicId: string;
    players: PublicPlayer[];
    publicClues: ClueView[];
    yourClues: ClueView[];
    groupChatHistory: PublicMessage[];
    yourPrivateChats: Record<string, PublicMessage[]>; // keyed by NPC characterId
    voteCount: number;
    youVotedFor?: string;
    // C8 investigation budget (public-safe): the per-phase cap, and where THIS player has searched in the current
    // phase, one entry for every search spent.
    investigationBudget: number;
    yourSearches: string[];
    /** While they search: the places that this player has seen something of already, and that have more. */
    unfinishedPlaces: string[];
    // C9 voting integrity (public-safe counts only — never who-voted-for-whom pre-reveal): how many
    // connected humans there are, how many have voted, whether all have, and the tie-revote counter.
    connectedHumanCount: number;
    humansVotedCount: number;
    allHumansVoted: boolean;
    voteRevoteCount: number;
    /** After a tie: between whom the next vote decides. */
    runoff?: string[];
    standIns: StandIns;
    /** Every NPC has voted. */
    standInsVoted: boolean;
    /** The character who still owes this player an answer in private. */
    awaiting?: string;
  };
  you: Pick<Player, 'publicId' | 'name' | 'assignedCharacterId'>;
  scenario: ScenarioPublic;
  /** This player's own script, once the characters are dealt. */
  yourCharacter: CharacterScript | null;
  reveal?: RevealInfo; // only when currentPhase === 'REVEAL'
}

/** What a classic room tells whoever has its code: what the case is about, and what it looks like. */
export interface ClassicInvitation {
  playerCount: number;
  /** One for every character. */
  seatCount: number;
  scenarioTitle: string;
  description: string;
  theme?: ThemeKey;
  picture?: ImageAsset;
}

/** What the routes of classic mode refuse for reasons of their own, besides `ActionError['code']`. */
export type ClassicCode =
  | 'stale_phase' | 'awaiting_votes' | 'deadline_not_reached' | 'outdated' | 'invalid_scenario' | 'unsolvable' | 'too_large'
  /** An NPC had nothing to say to a private question. It is as if it had not been asked. */
  | 'no_answer';
