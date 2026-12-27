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

- **KI-104 · A real language model.** There was no key during the rebuild. Free questions, and the suspects of classic mode, were
  only tried with the stand-in (`MM_FAKE_LLM`), which answers at every speed and fails in every way, but does not improvise.
  With a key: ask everybody in every case a few things that are not in their topics, and try to talk a secret out of them.
- **KI-105 · The open internet.** The game is made for a home network. How the server holds up against strangers was not
  tested. Before it goes on a public address, that belongs to be done by somebody who may, together with KI-111 and KI-112.

## Small things, left undone on purpose

Found by the reviewers of 27 December, none of them in the way of a game.

- **KI-122 · Keyboard and screen reader.** Enter and space do not put away the slip of a search (Escape does). In the tray of
  cards every card is a stop for Tab. After a change of screen a screen reader is not told where it is, it reads the statements
  of the file as "9 pieces", and what the assistant says sits inside a button, where TalkBack may leave it out.
- **KI-123 · A piece of evidence cannot be enlarged with two fingers**, they turn it. It opens large anyway.
- **KI-124 · The map is laid out several times** when a place is opened from it: the longest pause between two screens, on a
  tablet in landscape.
- **KI-125 · The QR code on localhost** is larger than it has to be.
- **KI-126 · Insides of the kit.** About a hundred rules in the styles of screens name classes inside kit components, and
  there are five kinds of small portrait where one would do. `components/kit/Ticker.css` is not in the kit's layer.
- **KI-127 · Classic mode.** The note about a tie lies on faces for a few seconds. Whoever reads further up and then says
  something stays up there. The cords of a search do not end exactly at the things. After a game of an own script the home
  page has another case in front.
- **KI-128 · Voices.** They are synthetic, and one hears it. Two rounds of repairs are done; of the lines that were heard again
  at the end (195 of 464, by a model, not by a person) 157 were fine and 17 have a word that is read wrongly:

  | Case | heard | fine | a word wrong |
  |---|---|---|---|
  | tutorial-case | 36 | 29 | 3 |
  | storm-mansion | 48 | 38 | 5 |
  | shanghai-room | 70 | 59 | 5 |
  | tang-magistrate | 41 | 31 | 4 |

  The rest has small faults in the sound. A third round would bring little: the second one gained one to six lines per case. The words
  are always on the screen, and the voices have a volume of their own in the settings. A speech model that acts better
  would be the next step; what comes before and after it (`scripts/assets/voices/README.md`) can stay.
- **KI-129 · A script from before the rebuild.** Nothing reads `data/scenarios/storm-mansion.json` any more. It can go as soon
  as the owner agrees.

## Limits by design

- **KI-111 · One process.** Live events, presence and all limits (actions, questions, new rooms, calls to the
  model) live in memory. A second container would not hear the first, and would grant every limit once more.
- **KI-112 · Client address.** `clientIp` believes `X-Forwarded-For`. A public server needs a proxy that sets this header
  itself, otherwise a caller can invent addresses and get around the limits.
- **KI-113 · Model regions.** Google and Anthropic do not offer their APIs everywhere, among others not in mainland China,
  Hong Kong and Macau, and Google asks for players of 18 and over. Without a key the game runs on written lines.
