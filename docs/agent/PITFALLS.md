# Pitfalls (踩过的坑)

> Long-term memory of things that surprised us / cost time. Append when something bites you.
> Each: symptom → cause → what to do. Remove an entry when the code no longer allows it.

## Tooling

### `npx tsc` and `npx eslint` pull the wrong package
Use the local binaries: `./node_modules/.bin/tsc --noEmit -p .`, `./node_modules/.bin/eslint <files>`.

### `npm install` fails with a broken global cache on this machine
Pass a cache folder of your own: `npm install --cache <folder>`.

### Tests cannot resolve `@/…`
- **Symptom:** `ERR_MODULE_NOT_FOUND: @/lib/…` when `npm test` runs.
- **Cause:** tests run on node's type stripping, which knows no path aliases.
- **Do:** in every module a test loads, value imports are relative and end in `.ts`; `@/` only for `import type`.

### Two instances of the app overwrite each other's `.next`
Start extra ones with `node scripts/dev/serve.mjs wN`. Next adds `.next-wN/types` to `tsconfig.json` on its own when it is
missing. Leave that out of commits. Before many are started at once, add the lines for all of them: the instances race.

### A build folder holds a link to the real `better-sqlite3`
`.next*/node_modules` and `.next*/dev/node_modules` link into `node_modules`. Delete build folders with `rm -rf` in Git Bash,
which removes the link and not what it points to; do not use a tool that follows links.

### A dev server forgets its counters when a file changes
`next dev` loads a changed module again, and with it goes whatever it kept in memory, the counters of the rate limits for
example. A check that runs for minutes while others are saving files (or while a copy of the project is being synchronised)
then reports limits that do not hold. Run it against a build, or in a copy of your own.

### A dev server answers existing routes with an HTML 404
It happens while somebody else is saving files. Repeat with `serve.mjs wN --prod` before you suspect the route.

### A new case or new pictures do not show up
The server only knows the files listed in `lib/cases/bundle.generated.ts`. `build.ts --write`, `build-images.mjs` and
`locate-hotspots.mjs` refresh it; after copying files by hand run `node scripts/case/bundle.mjs`.

### agy: a model slug that ends in `-low`/`-high` must not be combined with `--effort`
It ends in seconds with "no usable answer". The thinking level is part of the slug.

### agy: a whole rewrite of a big file writes nothing
- **Symptom:** a run ends after an hour with `SUCCESS` or an error, and the file is unchanged.
- **Cause:** one answer of the model ends at 65,536 tokens; a 200 KB Chinese file does not fit into it.
- **Do:** ask for small edits in place, a few thousand characters at a time, and compare the file before and after. A run
  that fails at once with "model … is not recognized" and 0 tokens is a hiccup of the service: start it again.

### codex: `--sandbox workspace-write` cannot start node or PowerShell on this machine
- **Symptom:** every command of codex ends with -1073741502 (0xC0000142), only `cmd /c type …` and `dir` work.
- **Cause:** a library fails to initialise under the restricted token of the Windows sandbox (seen with the setting
  `[windows] sandbox = "unelevated"`); programs that need little more than the kernel get through.
- **Do:** leave the flag out (codex then uses the permissions of its own settings) and check afterwards what it touched.

### Generated sound: a list of what must not be heard is a shopping list
- **Symptom:** the flute, the ducks and the traffic that the brief forbids are exactly what one gets; pieces longer than 55 s
  break off.
- **Do:** describe only what is wanted, one continuous texture or one or two instruments, "46–48 seconds long". Streets,
  crowds and anything outdoors by day come with modern traffic, whatever the brief says; two places therefore share the air
  of another one (`SAME_AIR` in `scripts/assets/build-audio.mjs`). Let somebody with ears judge several takes.

### Voices: the raw speaker signature says that everybody is everybody
- **Symptom:** the cosine between two people is 0.98, between two takes of one person as well.
- **Do:** subtract the mean of all voices first (`Faces` in `scripts/assets/voices/voices.py`): the same person is above 0.6
  then, others below 0.5.

### `fork: Resource temporarily unavailable`, builds that end without a message
Windows is out of memory it may promise (error 0xC0000017), long before the memory itself is full. The limit is the memory plus
the page file, which grows by itself up to an eighth of the disk. Look at `Get-CimInstance Win32_OperatingSystem | %
FreeVirtualMemory` first. What takes the most here:
- **WSL**: what `memory=` in `.wslconfig` allows it (64 of 94 GB on the machine this was built on), plus every page Linux touches
  (`vmmemWSL`, shrinks slowly), plus what a program in there takes on the graphics card (the speech model: 12 GB).
- **Playwright's WebKit on Windows** loses about 1,700 handles and 100 MB for every second something moves, until it is closed.
  Start it anew for every few screens, or use the one inside WSL (`MM_BROWSERS`, see ARCHITECTURE).
- A development server: 1 to 2 GB. `serve.mjs wN --of wM` needs a tenth of that. A WebKit page of the game: 1 to 1.7 GB.
- **Programs that have ended.** On the Lenovo machine this was built on, the "Lenovo Dispatcher service" keeps a handle to every
  program that ever ran and never lets go. After four days there were 136,000 finished processes in the kernel and 616 running
  ones; no list of processes shows them, they only make memory and promise disappear (tens of GB). `Get-Process
  LNVDispatcherService | % HandleCount` tells. Restarting the service `LenovoProcessManagement` (as administrator, the owner's
  decision) or the computer gives it all back.

When nothing is left at all, **the whole Linux machine dies** (event 2004 in the system log), with everything in it: at 06:47 on
27 December our browsers and servers took the owner's own work down with them. So whatever we run in WSL runs in a group with an
upper limit, and then one of our programs ends instead:
- `systemd-run --user --scope --slice=mm.slice …` starts a program in the group; `systemctl --user set-property --runtime mm.slice
  MemoryHigh=20G MemoryMax=23G` sets the limits, no root needed. Programs that already run can be moved in with
  `StartTransientUnit` and their `PIDs` over D-Bus. That happens a moment later, not at once.
- Chromium moves itself out of any group into one of its own, unless it finds no message bus: `DBUS_SESSION_BUS_ADDRESS=disabled:`.
- `playwright-core run-server --max-clients 8` lets eight browsers run at a time, the next ones wait in a queue. A script that
  holds one browser and waits for a second can block all others: several players are several contexts of one browser.
- After such a crash Chromium inside WSL draws nothing, not even a blank page, or stops after two or three minutes:
  `requestAnimationFrame` never fires, clicks and screenshots time out, and it looks as if our page hung. It holds on to WSL's
  desktop side, whose compositor (weston) has been restarting every few seconds since. Start it without any of it: `env -u
  XDG_RUNTIME_DIR -u DISPLAY -u WAYLAND_DISPLAY -u PULSE_SERVER -u WSL_INTEROP -u WSL2_GUI_APPS_ENABLED`. Then it draws 60 frames a
  second for as long as anybody has looked (five minutes), and sound still runs. WebKit does not mind.
- Before a "hang" in one browser is anybody's bug, open `about:blank` there and count its frames.
- What Linux keeps of files it has read counts as taken by WSL. `posix_fadvise(…, POSIX_FADV_DONTNEED)` on our own files gives it
  back without root: 9 GB after a run of the speech model.

### Two programs on one port
Windows lets one program listen on `0.0.0.0` and another on `[::]` with the same port. `localhost` then reaches the wrong one.
`scripts/play.mjs` tries both sides.

### `next start` does not end on SIGTERM
As long as an event stream is open it waits for it. Give it a deadline (`stop_grace_period`), then kill it. SQLite does not mind.

### `better-sqlite3` needs a ready-made file for the version of Node
If there is none, it wants a compiler. After raising Node check the releases of the package; npm 12 also runs its install
script only when `allowScripts` in `package.json` says so.

### Git Bash rewrites `/tmp/…` only in arguments
Inside a script or inline code the path stays as it is and points nowhere on Windows. Pass paths as arguments.

## Framework

### Turbopack keeps reporting `Can't resolve ….css` for a file that exists by now
Its persistent cache remembers the miss. Delete the build folder of that instance (`.next-wN`).

### `app/favicon.ico` without an alpha channel turns every page into a 500
Next decodes the PNGs inside. `build-brand.mjs` adds the channel.

### Next.js 16 route params are async
Route handlers and pages receive `params` as a promise.

### Route handlers and pages do not share module state
Module-level singletons that both need (bus, database, presence) live on `globalThis`.

### A deleted page breaks every build until the types are generated again
`.next/types/validator.ts` still imports it, so `tsc` and `next build` fail in all build folders. Run
`./node_modules/.bin/next typegen`.

### Next corrects the address a moment late
Its own `replaceState` may land on the history entry one has just gone back to. Where the player is comes from the state of
the entry (`lib/client/back-stack.ts`), not from the address.

### A page of `next dev` stays dead without its WebSocket
Since 16.5 a page of the development server does not hydrate before `/_next/hmr` is connected, and the server refuses
that to every host name but `localhost` and the ones in `allowedDevOrigins` (`next.config.ts` lists the addresses of this
computer). A proxy in front has to pass the upgrade on, as `scripts/e2e/device.mjs` does. A production build has no socket.

### A request body that is refused has to be read to the end
- **Symptom:** after a too large POST the next request on the same connection hangs for seconds, behind a proxy even for
  other players.
- **Do:** read and drop the rest, see `readBody` in `lib/room/requests.ts`.

## Browsers

### A home network over http is not a secure context
`crypto.randomUUID`, `navigator.serviceWorker`, `clipboard`, `wakeLock` and `share` are missing on the tablet, although
everything works on `localhost`. Only use them through `lib/client/`, and test with the LAN address as well.
Turbopack takes `navigator.serviceWorker` for granted: `navigator.serviceWorker ? a : b` arrives in the browser as `a`.
Ask `'serviceWorker' in navigator`, or write `navigator.serviceWorker?.`.

### Seat cookies and http
`Secure` follows the protocol of the request (`x-forwarded-proto`, otherwise the URL), not `NODE_ENV`. With a fixed
`Secure` a tablet on http loses its seat at once.

### Every browser on an iPad is WebKit
Chrome on the desktop proves little. `scripts/dev/browser.mjs` runs both engines. WebKit logs that it does not know the
viewport key `interactive-widget`; that is harmless and filtered there.

### iPads report themselves as Macs
`/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1`.

### Sound only after a real tap
`audio.unlock()` works in `click`, `pointerup` and `keydown` handlers, not in `pointerdown`, not after an `await`.

### Chinese input methods send Enter while composing
Before sending check `event.nativeEvent.isComposing || event.keyCode === 229`.

### Full-screen `filter: blur` and `backdrop-filter` drop frames on tablets
Blurred backgrounds are files (`ImageAsset.blur`). Animate only `transform` and `opacity`.

### Chrome's back button skips history entries that appeared without a tap
Call `go` and `openLayer` only in event handlers.

### WebKit takes 100 history calls in ten seconds, the next one ends the page
- **Symptom:** a script that plays fast lands on "This page couldn't load", in WebKit only and not every time. The console says
  "Attempt to use history.replaceState() more than 100 times per 10 seconds".
- **Cause:** Next writes the address while it renders, so nobody can catch the error. Whatever is played costs three calls:
  one of `guardScreen` in `lib/client/back-stack.ts`, two of Next. People need about 20 in ten seconds, and `guardScreen` stands
  back when there were 25 writes of our own.
- Never write to the history in a loop or while something is dragged.

### Next treats the query string as part of the page
Going back across a reload to an entry with another query loads the whole page again, which ends on the browser's error page
without a network. The place inside a room is therefore kept behind the `#`.

### WebKit takes a moving element for a jump of the page
- **Symptom:** a scroll container scrolls against an animation inside it, the camera stops in the wrong place. Or a page that
  scrolls smoothly to something new while something above it gets lower stops far too early. Not every time: it depends on how
  long a frame takes, so one correct picture proves nothing.
- **Cause:** scroll anchoring also reacts to `transform` animations within the container, and it is added to a smooth scroll.
- **Do:** `overflow-anchor: none` on every container that is moved by code.

### nginx holds back the live events
An event stream arrives only when it ends, unless the response says `X-Accel-Buffering: no` or the proxy has
`proxy_buffering off`.

### Six connections to a server, and one of them is the event stream
- **Symptom:** on a slow line nothing the player does goes through: it waits behind sounds, pictures and typeface slices until
  it times out.
- **Do:** fetch ahead one or two at a time (`inTurn` in `lib/client/audio.ts`, `fonts.ts`, `preload.ts`), with low priority, and
  give the first try of an action 20 seconds.

### A typeface file that did not arrive is never asked for again
Unless the rule that names it is put in once more (`lib/client/fonts.ts`). WebKit does not even send `loadingerror`, and as soon
as any stylesheet comes or goes it calls a lost file `unloaded` again: that it is lost shows only when it is asked for. A
stylesheet or script of an `import()` is different since Next 16.5: Turbopack tries twice, takes its `<link>` away and rejects,
and the next `import()` asks again. (Before, the `<link>` stayed and nothing asked again.)

### Observers have to go in a layout effect
A `ResizeObserver` that is disconnected in the clean-up of a plain effect still fires once when the ref is null already;
WebKit throws. Disconnect it in the clean-up of `useLayoutEffect`.

### Playwright's WebKit cannot intercept requests that pass the service worker
In a production build `page.route` sees nothing. Open the context with `serviceWorkers: 'block'` when a test delays or
refuses requests.

### Playwright keeps an old service worker alive
It attaches a debugger to the worker. While the old one is busy Chrome does not switch to the new one, and a reload hangs. Let
it come to rest before a test replaces `sw.js`. Real browsers switch at once.

### Playwright's WebKit on Windows is not Safari
It draws in software (slow), has no sound, ignores `perspective` and does not stretch justified Chinese. Its Linux build does
have sound, and `device.mjs` checks it there. Depth, justification and smoothness have to be judged in Chrome and then on a
real iPad.

### Playwright's headless shell does not follow a finger
- **Symptom:** touch events arrive, but trays, sheets and scenes do not move (`chromium_headless_shell` on Linux).
- **Do:** `launch()` in `scripts/dev/browser.mjs` asks for the full browser, `channel: 'chromium'`.

### A service worker finishes what the page has given up
An aborted `fetch` goes on in the worker, and the file is in its cache the next time. A test that counts on a slow network
has to use every file only once.

### Headless browsers say nothing about 60 frames
Headless Chrome composes in software as well. Its numbers compare a change with what was there before, no more.
On a busy machine WebKit draws one frame in a second: a smooth scroll starts a second late, and a tap lands where something
was before. A script that waits for something to arrive counts frames, not milliseconds (`scripts/e2e/hidden.ts`).

### A custom property that changes with every frame restyles everything below it
Custom properties are inherited. Write `transform` or `opacity` on the element itself.

### `@property` inside `@layer` is a warning, and does nothing
It belongs to the top level of `app/globals.css`. Names of `@keyframes` are global in every layer, too.

### The end of an animation can be reported late
On a busy tablet `onAnimationComplete` of `motion` arrives after the next state has been set, and a handler that sets a state
of its own undoes it: a thrown card lay on the page for good. Such a handler first asks whether the state is still the one
that has ended (`useDuel.ts`).

### A page that is called back before it has gone keeps its state
Inside `<AnimatePresence>` a component that comes back while it is leaving is not mounted again: timers have been cleared or
have fired, and what was lit stays lit. Whoever leaves such a page with something in progress puts it back when
`useIsPresent()` turns true again (`talk/LineUp.tsx`). And an element that has an `exit` but no `animate` stays as it went
if it comes back in the very moment the exit has ended: a black screen. Give it `initial={false}` and `animate` as well.

### What lies beside something that leaves takes a leap
- **Symptom:** an element with `layout` slides nicely at first, then stands somewhere else from one frame to the next, or flies off the
  screen and comes back. Pictures of the state at rest show nothing: log its place frame by frame.
- **Cause:** `<AnimatePresence>` takes away what has left in a render of its own, and what lies beside it is not measured again. An
  empty component inside `mode="wait"` makes it worse: for a moment neither the old nor the new part is there.
- **Do:** `<LayoutGroup>` around both. Only what has an `exit` goes into `<AnimatePresence>`, everything else into `onExitComplete`.
  What depends on the other part being there: `:has()`, so that both change in the same frame.

### Two transitions that belong together do not start together
- **Symptom:** an element that moves and grows at the same moment dips first and then comes back up.
- **Cause:** Chrome runs `translate`, `transform` and `opacity` on the compositor at once, while `max-height` waits two frames for it.
- **Do:** both by layout properties (`bottom` and `max-height`), or both by `transform`. And give a size that is only measured later a
  first value that is about right, or everything that depends on it moves twice.

### Reduced motion in WebKit
A tiny `transition-duration` for every element makes Safari start the transitions of type sizes over and over. Motion's
`reducedMotion` does not cover `transform` given as a string, `skipAnimations` does.

### An inner `overscroll-behavior` sends Chrome back in its history
`html` has `overscroll-behavior: none`, so that a finger that sweeps sideways does not leave the page. It counts only if the
sweep gets that far: a scroller with `contain` or `none` of its own stops it, whether it can scroll or not, and Chrome takes
the sweep for its own gesture (measured with Chrome 159 and touch on Windows). In here write `overscroll-behavior-y` only.

### A dashed border loses two of its sides in Safari
It happens where the density of the screen is not a whole number, or 3. `.dashed` of the kit draws the frame as a background.

### WebKit and the width of a flex item
For `max-content` it counts `width` and not `flex-basis`: a row that is as wide as its contents comes out too narrow, and the
last photograph touches the edge of the paper. Give the items a `width`.

### A canvas that is drawn much smaller than its picture flickers in WebKit
It takes single pixels and does not average. Draw from a copy of about the right size.

### A page with a service worker keeps its requests to itself in WebKit
Playwright's `page.route` does not see them, so a check that answers `/state` itself waits for something that never comes. Only
with a production build, only in WebKit, only from the second load on. `open(…, { isRouted: true })` of
`scripts/dev/browser.mjs` blocks the worker.

### Changing `location.hash` in a test
Next loads the whole page again on the way back. Use the navigation of the page, as a finger would.

### Safari does not focus a button that is tapped
Do not rely on `document.activeElement` or `:focus-within` after a tap.

### `letter-spacing` in vertical text
WebKit puts the space before the character, Chrome after it.

### `text-wrap: pretty` narrows Chinese paragraphs in WebKit
It leaves the last characters of most lines empty, in narrow columns that is one to four lines more. `balance` breaks lines
alike in both engines. Against a single character on the last line of a paragraph there is `<Tied>` in the kit.

### Lightning CSS drops `translate` next to `transform`
When one rule sets both properties, the build keeps `transform` alone. Write one of them, or put them on two elements.

### A new typeface file lays the page out twice
Everything moves when the letters arrive. What the game itself says is in files of our own that come with the page
(`app/Typeface.tsx`). Names of players and what the model makes up need slices of the package: load them before a screen shows
them (`loadFont(text)`).

### Leaving a room fetched typeface slices
- **Symptom:** Chrome asks for 300 KB of the package's slices, for words that are about to go.
- **Cause:** React takes away first what comes first in the tree. The `@font-face` rules were gone, the room was still there.
- **Do:** `<Typeface of={id} />` stands behind the room.

### Cutting a typeface
`subset-font` cannot merge: letters from two sources make two files. The big `chinese-simplified` file of
`@fontsource-variable/noto-serif-sc` lacks 5,819 letters that the numbered slices have, `wght.css` tells which slice has what.
An own cut under the family name of the package makes Chrome fetch the slices as well, so it has a name of its own.

### No screenshot shows a missing letter
Playwright waits for `document.fonts.ready` first. Only a video, or a look at `document.fonts`, shows gaps and changing letters.

### Turning the device throws away what was typed
A component tree that differs by layout is built anew when the layout changes. Keep the state above the switch.

### An address that is meant for another device
`location.origin` leads nowhere on a phone when the page was opened on `localhost`. Every link that leaves the device comes
from `addressOf` in `components/shared/invite.ts`.

### Listeners on `window` run in the order they were added
Also for events sent to `window` itself, such as `popstate`: `capture` does not move one to the front.

## Model

### `textStream` swallows errors
A failed call looks like an empty answer. `generateReply` in `lib/agents/llm-provider.ts` reads the full stream and returns a
reason; every call goes through it.

### `temperature`, `topP`, `topK` are refused with a 400 by the current models
The parameters per model are in `SETTINGS` of `llm-provider.ts`. Confirm Claude ids and parameters with the `claude-api`
skill before changing them, never from memory.

### Error objects of the SDK contain the whole prompt
Log the error name and status only, and never send them to a client.

### Who may use a model key
Neither Google nor Anthropic offers its API in mainland China, Hong Kong or Macau, and Google asks for players of 18 and
over ([Google terms](https://aistudio.google.com/docs/terms), [regions](https://aistudio.google.com/docs/available-regions),
[Anthropic regions](https://www.anthropic.com/supported-countries); checked 2026-12-26). The game is complete without a key.

## Rules of the game

### A view must not say how much is missing
Totals, remainders and different error texts for locked and unknown ids all give something away. New fields of a case reach
the client only when `projection.ts` picks them; `tests/case-isolation.test.ts` fails when an unearned text gets through.

### Real cases must not appear in logs, test output or type errors
Case JSON is imported as `unknown`; messages carry ids, codes and paths.

### Classic mode: NPCs only know public clues
Private clues go to the player's notebook. An NPC cannot refer to them unless somebody says them aloud.
