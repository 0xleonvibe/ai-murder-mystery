# Known issues

> What is wrong or unproven right now. Add what you find, delete what you fix; the fix itself is recorded in git, and in
> PITFALLS when others could run into it again.
> KI-001 … KI-066 described the game before the rebuild of 2026-12 and are closed or gone with the code. Comments and
> DECISIONS still name some of them: `git show 7eb51f3:docs/agent/KNOWN-ISSUES.md`.

## Not proven yet

- **KI-101 · Real devices.** Every screen was checked in Chrome and in WebKit at tablet and phone sizes, but on a PC. Still to
  be tried on an iPad and an Android phone: smoothness, sound after the first tap and after a call, the back gesture, the home screen
  app, the keyboard, the wake lock, heat and battery. The list is at the end of `docs/design/CLIENT-API.md`.
- **KI-102 · Sound in Safari.** `scripts/e2e/device.mjs … sound loops` passes in WebKit's Linux build (first tap, crossfades,
  loops without a gap, a context that broke, muted, offline), but not even a computer can play what an iPad does around it:
  the mute switch, calls, the lock screen, another app that takes the sound.
- **KI-103 · Docker.** There is no Docker on the development machine. Every step of the Dockerfile was carried out by hand on
  Linux (aarch64, with exactly the files `.dockerignore` lets through, as uid 1001), and the server passed `scripts/e2e/api.mjs`.
  Still to be done once: `docker compose up -d --build` itself, and x64.

## Limits by design

- **KI-111 · One process.** Live events, presence and all limits (actions, questions, new rooms, calls to the
  model) live in memory. A second container would not hear the first, and would grant every limit once more.
- **KI-112 · Client address.** `clientIp` believes `X-Forwarded-For`. A public server needs a proxy that sets this header
  itself, otherwise a caller can invent addresses and get around the limits.
- **KI-113 · Model regions.** Google and Anthropic do not offer their APIs everywhere, among others not in mainland China,
  Hong Kong and Macau, and Google asks for players of 18 and over. Without a key the game runs on written lines.
