'use client';

import { createContext, use } from 'react';

import type { ThemeKey } from '@/types/case';

/** Goes together with `data-theme` on the same element, for the few parts that pick pictures in script. */
export const ThemeContext = createContext<ThemeKey>('tutorial');

export const useTheme = (): ThemeKey => use(ThemeContext);
