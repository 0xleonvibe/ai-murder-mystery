import type { Emotion } from '@/types/case';

const STEPS: readonly Emotion[] = ['guarded', 'angry', 'shock', 'sorrow'];

/** The face of somebody who has lost this much of the argument (0–1), when the text says nothing about it. */
export const composure = (lost: number): Emotion => STEPS[Math.min(STEPS.length - 1, Math.floor(lost * STEPS.length))];
