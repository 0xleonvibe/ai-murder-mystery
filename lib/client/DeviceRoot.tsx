'use client';

import { useEffect, useLayoutEffect } from 'react';

import { startAudio } from './audio.ts';
import { blockTouchMenu, trackWindowControls } from './device.ts';
import { startFont } from './fonts.ts';
import { trackInstall } from './install.ts';
import { useSettings } from './settings.ts';
import { trackUpdates } from './update.ts';
import { trackKeyboard } from './use-keyboard-inset.ts';

/** Mounted once in the root layout: connects the page to the device it runs on. Draws nothing. */
export function DeviceRoot() {
  const fontScale = useSettings(settings => settings.fontScale);

  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--fs', String(fontScale));
  }, [fontScale]);

  useEffect(() => {
    const stops = [startFont(), startAudio(), trackKeyboard(), trackWindowControls(), blockTouchMenu(), trackInstall(), trackUpdates()];
    return () => stops.forEach(stop => stop());
  }, []);

  return null;
}
