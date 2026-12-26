// What screens keep asking a view for. The people are the `detectives` of a case, or the `players` of a classic room.

import type { CaseView } from '@/types/case';

/** Who sits in front of this screen. */
export const selfOf = <T extends { isSelf: boolean }>(people: readonly T[]): T | undefined => people.find(({ isSelf }) => isSelf);

/** Who decides when it goes on. */
export const hostOf = <T extends { isHost: boolean }>(people: readonly T[]): T | undefined => people.find(({ isHost }) => isHost);

/** The right one has been convicted, even if not everything about it was right. */
export const isSolved = (epilogue: CaseView['epilogue']): boolean => epilogue?.ending === 'perfect' || epilogue?.ending === 'solved';
