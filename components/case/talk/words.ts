import type { SuspectView } from '@/types/case';

export const pronoun = ({ gender }: SuspectView): string => (gender === 'female' ? '她' : '他');
