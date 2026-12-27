// What happened between two views that a player should hear about, wherever they are looking.

import type { PlayerRoomView } from '@/types/game';

import { hostOf } from '../view.ts';

/** Short sentences, in the order in which they are to be said. */
export function newsBetween(before: PlayerRoomView, now: PlayerRoomView): string[] {
  const characterName = (id?: string) => now.scenario.characters.find(character => character.id === id)?.name ?? '';
  const others = now.room.players.filter(player => !player.isSelf);
  const news: string[] = [];

  if (now.room.status === 'lobby') {
    const known = new Set(before.room.players.map(player => player.publicId));
    const here = new Set(now.room.players.map(player => player.publicId));
    for (const { publicId, name } of before.room.players) if (!here.has(publicId)) news.push(`${name}离开了`);
    for (const { publicId, name } of others) if (!known.has(publicId)) news.push(`${name}坐下了`);
  }

  for (const player of others) {
    const was = before.room.players.find(other => other.publicId === player.publicId);
    if (!was || was.controlledByNpc === player.controlledByNpc || !player.assignedCharacterId) continue;
    const role = characterName(player.assignedCharacterId);
    // The assignment itself is no news of this kind: before the start nobody controls anything.
    if (was.assignedCharacterId) news.push(player.controlledByNpc ? `${player.name}离席了，${role}由别人接着演` : `${player.name}回来了，接着演${role}`);
  }

  const host = hostOf(now.room.players);
  // At the end nobody has anything to lead any more, and everybody leaves when they like.
  if (host && before.room.hostPublicId !== host.publicId && now.room.status !== 'finished') {
    // Because one has left, or has come back. That is one piece of news.
    news.push([...news.splice(-1), host.isSelf ? '现在由你来主持' : `现在由${host.name}主持`].join('，'));
  }

  for (const [characterId, thread] of Object.entries(now.room.yourPrivateChats)) {
    const last = thread[thread.length - 1];
    const isNew = !(before.room.yourPrivateChats[characterId] ?? []).some(message => message.id === last?.id);
    if (last?.role === 'player' && last.authorPublicId !== now.you.publicId && isNew) news.push(`${characterName(characterId)}私下跟你说了句话`);
  }

  if (now.room.nextGameBy && !before.room.nextGameBy) news.push(`${now.room.nextGameBy}又开了一局`);
  if (now.room.voteRevoteCount > before.room.voteRevoteCount) news.push('平票，只在票数最多的几个人里再投一次');
  return news.map(sentence => `${sentence}。`);
}
