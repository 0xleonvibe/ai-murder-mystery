'use client';

import { useMemo } from 'react';

import type { ImageAsset } from '@/types/case';
import type { CharacterPublic, PublicPlayer } from '@/types/game';

import { useRoom } from './store.ts';

/** A character of the story, and whoever plays them. */
export interface Person {
  id: string;
  name: string;
  title: string;
  age: number;
  intro: string;
  relations: { personId: string; text: string }[];
  /** A standing figure, cut out. */
  portrait?: ImageAsset;
  isYou: boolean;
  /** Who drew the character, whether they are still here or not. */
  player?: PublicPlayer;
  /** Nobody at the table speaks for them. */
  isStandIn: boolean;
}

/** Everybody in the story, in the order of the script. */
export function useCast(): Person[] {
  const { scenario, room } = useRoom();
  return useMemo(() => scenario.characters.map((character): Person => {
    const player = room.players.find(({ assignedCharacterId }) => assignedCharacterId === character.id);
    return {
      ...facts(character),
      isYou: player?.isSelf ?? false,
      player,
      isStandIn: !player || player.controlledByNpc,
    };
  }), [scenario, room.players]);
}

function facts({ id, name, occupation, age, portrait, publicInfo, publicRelations }: CharacterPublic) {
  return {
    id, name, title: occupation, age, portrait, intro: publicInfo,
    relations: publicRelations.map(({ characterId, publicRelation }) => ({ personId: characterId, text: publicRelation })),
  };
}

/** A name that leaves no room for other words on the line. */
export function isLong(name: string): boolean {
  return name.length > 6;
}

/** Who sits behind the character: 「沈砚」「沈砚，不在」「补位」. */
export function playedBy({ player, isYou, isStandIn }: Person): string {
  if (isYou) return '你';
  if (!player) return '补位';
  if (isStandIn) return `${player.name}离席，补位`;
  return player.connected ? player.name : `${player.name}，暂时不在`;
}
