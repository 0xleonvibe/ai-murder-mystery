import type { Section } from '@/lib/client/nav';

/** The navigation bar, from top to bottom or from left to right. */
export const SECTIONS: readonly { id: Section; label: string }[] = [
  { id: 'map', label: '地图' },
  { id: 'talk', label: '问话' },
  { id: 'file', label: '卷宗' },
  { id: 'board', label: '推理' },
  { id: 'help', label: '助手' },
];
