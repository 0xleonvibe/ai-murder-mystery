// 再来一局: the players of a game that is over find each other in the next one, whoever asks for it first. The same in
// both modes.

import { codeOf, playAll } from './room-setup.ts';

import type { Room } from '@/types/game';

import { toScenario } from '../lib/case-engine/classic-adapter.ts';
import * as rooms from '../lib/cases/room-case.ts';
import { FLOWS } from '../lib/game-engine/flow.ts';
import { startGame } from '../lib/game-engine/room-engine.ts';
import { subscribe } from '../lib/realtime/room-bus.ts';
import { playAgain } from '../lib/room/again.ts';
import { connect, disconnect } from '../lib/room/presence.ts';
import { removePlayer, sitDown } from '../lib/room/seats.ts';
import { projectRoomForPlayer } from '../lib/scenarios/projection.ts';
import { createRoom, getRoom, updateRoom } from '../lib/store/rooms.ts';
import { miniAssets, miniCase } from './fixtures/mini-case.ts';
import { check, finish } from './support/check.ts';
import { ACT1, ACT2, WIN } from './support/game.ts';

const { openCaseRoom, projectRoomCase } = rooms;
const scenario = toScenario(miniCase, miniAssets);
const stored = (room: Room): Room => getRoom(room.id)!;
const nameIn = (room: Room, playerId: string): string | undefined => stored(room).players.find(({ id }) => id === playerId)?.name;

interface Mode {
  open: (hostName: string) => Room;
  /** Plays the game to its end. */
  end: (room: Room) => void;
  begin: (room: Room) => void;
  /** The whole view of a player, as it is sent. */
  view: (room: Room, playerId: string) => { by?: string; text: string };
}

const MODES: Record<string, Mode> = {
  detective: {
    open: hostName => openCaseRoom('mini-case', hostName),
    end: room => playAll(rooms, room, stored(room).hostPlayerId, [...ACT1, ...ACT2, ...WIN]),
    begin: room => playAll(rooms, room, stored(room).hostPlayerId, [{ type: 'begin' }]),
    view: (room, playerId) => {
      const view = projectRoomCase(stored(room), playerId)!;
      return { by: view.nextGameBy, text: JSON.stringify(view) };
    },
  },
  classic: {
    open: hostName => createRoom({ scenarioId: scenario.id, hostName, flowId: 'quick', autoAdvance: true, customScenario: scenario }),
    end: room => void updateRoom(room.id, current => ({ ...startGame(current, scenario, 0), status: 'finished', currentPhase: 'REVEAL' })),
    begin: room => void updateRoom(room.id, current => startGame(current, scenario, 0)),
    view: (room, playerId) => {
      const view = projectRoomForPlayer(stored(room), scenario, playerId)!;
      return { by: view.room.nextGameBy, text: JSON.stringify(view) };
    },
  },
};

for (const [mode, { open, end, begin, view }] of Object.entries(MODES)) {
  const isDetective = mode === 'detective';
  /** A finished game of three, of whom everybody is still there. */
  const finished = (): { room: Room; players: string[] } => {
    const room = open('沈砚');
    const players = [room.hostPlayerId, ...['顾平', '林晚'].map(name => sitDown(room.id, name).player.id)];
    for (const playerId of players) connect(room.id, playerId);
    end(room);
    return { room, players };
  };
  /** How often the pages of a room are told to look again while `step` runs. */
  const heard = (room: Room, step: () => void): number => {
    let count = 0;
    const stop = subscribe(room.id, ({ type }) => { if (type === 'case_changed' || type === 'room_state') count += 1; });
    step();
    stop();
    return count;
  };

  console.log(`After a ${mode} game:`);
  {
    const early = open('沈砚');
    check('there is no next one before the end', codeOf(() => playAgain(early.id, early.hostPlayerId)) === 'wrong_stage' && !stored(early).again);

    const { room, players: [host, second, third] } = finished();
    check('nor for somebody who was not there', codeOf(() => playAgain(room.id, 'stranger')) === 'unauthenticated' && codeOf(() => playAgain('nowhere', host)) === 'not_found');
    check('at first nobody has opened one', [host, second, third].every(playerId => view(room, playerId).by === undefined) && codeOf(() => playAgain(room.id, host, true)) === 'not_available' && !stored(room).again);

    let opened = playAgain(room.id, second);
    const next = opened.room;
    check('whoever asks first runs a new room under the old name', next.id !== room.id && next.code !== room.code && next.status === 'lobby' && next.hostPlayerId === opened.playerId && nameIn(next, opened.playerId) === '顾平' && next.players.length === 1);
    check('with the same story and the same rules', next.scenarioId === room.scenarioId && next.mode === room.mode && next.phaseSequence!.join() === room.phaseSequence!.join() && next.autoAdvance === room.autoAdvance && JSON.stringify(next.customScenario) === JSON.stringify(room.customScenario));
    check('and with nothing of the last game', isDetective ? next.caseState!.stage === 'briefing' && next.caseState!.log.length === 0 : Object.keys(next.characterControl).length === 0);

    check('the others learn who it was, and nothing else', [host, third].every(playerId => view(room, playerId).by === '顾平') && [host, third].every(playerId => [next.id, next.code, opened.playerId, second].every(secret => !view(room, playerId).text.includes(secret))));
    check('whoever has opened it is not asked to follow', view(room, second).by === undefined);

    const joined = playAgain(room.id, host, true);
    check('they get into the same room under their names', joined.room.id === next.id && nameIn(next, joined.playerId) === '沈砚' && stored(next).hostPlayerId === opened.playerId && joined.playerId !== host);
    check('also somebody who has not seen it yet, and asks in the same moment', playAgain(room.id, third).room.id === next.id && stored(next).players.map(({ name }) => name).join() === '顾平,沈砚,林晚');
    const seats = JSON.stringify(stored(next).players);
    check('asking again leads back to the same seat', playAgain(room.id, host).playerId === joined.playerId && playAgain(room.id, host, true).playerId === joined.playerId && playAgain(room.id, second).playerId === opened.playerId && JSON.stringify(stored(next).players) === seats);

    begin(next);
    check('those who are in it get back while it is played', view(room, host).by === '顾平' && playAgain(room.id, host, true).playerId === joined.playerId);
    opened = playAgain(room.id, second);
    check('whoever has opened it starts from the beginning once more', opened.room.id !== next.id && opened.room.status === 'lobby' && stored(room).again!.roomId === opened.room.id);
    check('and the others can follow there as well', view(room, host).by === '顾平' && playAgain(room.id, host, true).room.id === opened.room.id);
  }
  {
    const { room, players: [host, second, third] } = finished();
    check('the pages of the others are told', heard(room, () => playAgain(room.id, host)) === 1);
    const next = getRoom(stored(room).again!.roomId)!;
    check('so are those of the new room, when somebody comes after', heard(next, () => playAgain(room.id, second, true)) === 1);
    begin(next);
    if (isDetective) {
      check('whoever is late joins in the middle', view(room, third).by === '沈砚' && playAgain(room.id, third, true).room.id === next.id && stored(next).caseState!.stage === 'prologue');
    } else {
      check('whoever is late is not promised a seat', view(room, third).by === undefined);
      check('and told so instead of ending up alone', codeOf(() => playAgain(room.id, third, true)) === 'not_available' && stored(room).again!.roomId === next.id);
      check('but may open another room', playAgain(room.id, third).room.id !== next.id && view(room, host).by === '林晚');
    }
  }
  {
    const { room, players: [host, second, third] } = finished();
    const { room: next } = playAgain(room.id, host);
    const strangers = Array.from({ length: isDetective ? 3 : scenario.characters.length - 1 }, (_, i) => sitDown(next.id, `客${i}`).player.id);
    for (const playerId of [stored(next).hostPlayerId, ...strangers]) connect(next.id, playerId);
    check('a room that others have filled is not offered', view(room, second).by === undefined && codeOf(() => playAgain(room.id, second, true)) === 'not_available');
    disconnect(next.id, strangers[0]);
    removePlayer(next.id, stored(next).hostPlayerId, stored(next).players.find(({ id }) => id === strangers[0])!.publicId);
    check('until somebody leaves', view(room, second).by === '沈砚');

    const sent = playAgain(room.id, second, true).playerId;
    connect(next.id, sent);
    removePlayer(next.id, stored(next).hostPlayerId, stored(next).players.find(({ id }) => id === sent)!.publicId);
    check('nor to somebody whom the host has sent away', view(room, second).by === undefined && codeOf(() => playAgain(room.id, second, true)) === 'not_available' && view(room, third).by === '沈砚');
  }
  {
    const { room, players: [host, second] } = finished();
    const { room: next } = playAgain(room.id, host);
    playAgain(room.id, second);
    end(next);
    check('once that is over too, there is none to follow', view(room, second).by === undefined && view(room, host).by === undefined);
    const { room: third } = playAgain(room.id, second);
    check('and the next one is a new one', third.id !== next.id && third.status === 'lobby' && third.players.length === 1 && view(room, host).by === '顾平');
  }
  {
    const room = open('沈砚');
    connect(room.id, room.hostPlayerId);
    end(room);
    const first = playAgain(room.id, room.hostPlayerId);
    check('somebody who plays alone opens a room, and the same one when the answer was lost', first.room.status === 'lobby' && playAgain(room.id, room.hostPlayerId).room.id === first.room.id && view(room, room.hostPlayerId).by === undefined);
  }
}

console.log('The rules of a classic game:');
for (const flowId of ['standard', 'quick'] as const) {
  const room = createRoom({ scenarioId: scenario.id, hostName: '沈砚', flowId, customScenario: scenario });
  MODES.classic.end(room);
  check(`a ${flowId} game is followed by a ${flowId} one`, playAgain(room.id, room.hostPlayerId).room.phaseSequence!.join() === FLOWS[flowId].join());
}

finish();
