import type { CaseCard } from '@/types/case';

/** 撕票: the two ways to play. */
export const TICKETS = {
  detective: { label: '侦探', how: '勘查现场，当面拆穿谎话。', more: '约上朋友，线索大家共用。' },
  classic: { label: '入局', how: '扮成案中一人，也许就是凶手。', more: '几轮争辩，投票指凶。' },
};

/** Said once before another game is begun, and what the key says after that. */
export const DOUBTS = {
  spoilt: { text: '真相你已经知道了，还要从头走一遍吗？', yes: '照样开始' },
  begun: { text: '原来那一局留在这一页，随时能翻回去。', yes: '另开一局' },
};
export type Doubt = (typeof DOUBTS)[keyof typeof DOUBTS];

export const DIFFICULTY: Record<CaseCard['difficulty'], string> = { 1: '易', 2: '中', 3: '难' };
