import { audio, type SfxName } from '@/lib/client/audio';
import { haptic, type HapticKind } from '@/lib/client/haptics';

/** Every control answers a press with a sound and, where the device can, a short buzz. */
export function feedback(sound: SfxName, buzz: HapticKind = 'tap'): void {
  audio.play(sound);
  haptic(buzz);
}
