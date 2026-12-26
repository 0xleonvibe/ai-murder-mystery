// Whoever opens the file without naming a tab finds it the way it was closed.

import type { FileTab } from './nav.ts';
import { readStored, writeStored } from './storage.ts';

const KEY = 'mm:file-tab';
const TABS: readonly FileTab[] = ['evidence', 'statements', 'people', 'timeline'];

export const openTab = (asked?: FileTab): FileTab => asked ?? TABS.find(tab => tab === readStored(KEY)) ?? 'evidence';

export const keepTab = (tab: FileTab): void => writeStored(KEY, tab);
