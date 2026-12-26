'use client';

const isLocal = (hostname: string): boolean => ['localhost', '127.0.0.1', '[::1]'].includes(hostname);

/**
 * The room as others reach it: under the address this page was opened with, be it a domain, a proxy or the home network.
 * Only "localhost" is a different place on every device. There the server says how the home network reaches this
 * computer, if it knows (app/room/[code]/page.tsx).
 */
export function addressOf(code: string): string {
  const home = isLocal(location.hostname) ? document.querySelector<HTMLMetaElement>('meta[name="home-origin"]')?.content : undefined;
  return `${home ?? location.origin}/room/${code}`;
}

/** Nobody told: the address in the invitation leads nowhere on any other device. */
export const isOnlyHere = (): boolean => isLocal(new URL(addressOf('')).hostname);

/** Browsers offer it over https only. On a home network the address has to be copied instead. */
export const canShare = (): boolean => 'share' in navigator;

export async function share(code: string, title: string): Promise<void> {
  // Rejects when the player changes their mind.
  await navigator.share({ title, text: `一起来查「${title}」。房间码 ${code}`, url: addressOf(code) }).catch(() => undefined);
}

/** Copies the address, and returns what to tell the player: not every browser lets a page copy anything. */
export async function copyAndTell(code: string): Promise<string> {
  return (await copyAddress(code)) ? '网址复制好了，发给朋友就行。' : '这里复制不了。按住纸上的网址，自己选中。';
}

/** false: this browser does not let a page copy anything. */
async function copyAddress(code: string): Promise<boolean> {
  const address = addressOf(code);
  try {
    await navigator.clipboard.writeText(address);
    return true;
  } catch {
    return copySelected(address);
  }
}

/** The way from before the clipboard interface, which also works without https. */
function copySelected(text: string): boolean {
  const field = document.createElement('textarea');
  field.value = text;
  field.readOnly = true; // no keyboard on the way
  field.style.cssText = 'position: fixed; opacity: 0';
  document.body.append(field);
  field.focus({ preventScroll: true });
  field.setSelectionRange(0, text.length);
  const copied = document.execCommand('copy');
  field.remove();
  return copied;
}
