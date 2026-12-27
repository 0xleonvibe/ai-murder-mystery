// What the robot of play.mjs and classic.mjs sees and feels inside a page: what a finger finds on the screen, whether the
// picture answers it, and what is wrong with a screen before anybody has touched it. Browsers get it as text, so that it
// can only use what is in here.

/** Runs in every page before its own code, and leaves `robot` there. */
export function senses() {
  /** Resolves to 1, or to 0 if none has been drawn for a while. */
  const nextFrame = () => new Promise(resolve => {
    requestAnimationFrame(() => resolve(1));
    setTimeout(resolve, 250, 0);
  });
  const nameOf = element => (element ? [element.localName, ...element.classList].join('.') : 'the edge of the screen');

  const touch = { at: 0, answeredAt: 0 };
  const note = () => { if (touch.at) touch.answeredAt ||= performance.now(); };
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, ({ timeStamp }) => Object.assign(touch, { at: timeStamp, answeredAt: 0 }), true);
  // For Chrome it is a touch as well when Playwright looks at the page. Nobody has lit the lamp by that.
  Object.defineProperty(navigator, 'userActivation', { value: { get hasBeenActive() { return touch.at > 0; }, get isActive() { return touch.at > performance.now() - 5000; } } });
  const isSeen = ({ type, target, attributeName }) => {
    const element = target instanceof Element ? target : target.parentElement;
    return element && !element.closest('head, .sr-only') && (type !== 'attributes' || /^(class|style|inert|data-|aria-(pressed|expanded|selected|checked|current))/.test(attributeName));
  };
  new MutationObserver(changes => { if (changes.some(isSeen)) note(); }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  for (const type of ['animationstart', 'transitionrun', 'scroll', 'input']) addEventListener(type, note, { capture: true, passive: true });
  // The caret, and on a real device the keyboard.
  addEventListener('focusin', ({ target }) => { if (target.matches('input')) note(); });
  const { animate } = Element.prototype;
  Element.prototype.animate = function (...args) {
    note();
    return animate.apply(this, args);
  };

  // ── what a finger finds ──

  const within = (a, b) => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });
  const SCREEN = () => ({ left: 0, top: 0, right: innerWidth, bottom: innerHeight });
  const isDrawn = element => !element.closest('[inert]') && element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  /** A finger goes through it to what is behind. */
  const isOutOfReach = element => getComputedStyle(element).pointerEvents === 'none';
  /** What keeps a finger from touching it, and what may be different the next time. */
  const obstacle = ({ width, height, cover }, finger) => (cover ? [`lies ${width ? 'partly ' : ''}under ${cover}`]
    : Math.min(width, height) < finger ? ['leaves too little room for a finger', `${width}×${height} px around its middle`] : null);

  /** Where a finger can touch it. A mark is as large as the thing it stands on, and stands there with its middle: that is what is meant. */
  function boxOf(element) {
    const box = element.getBoundingClientRect(), { left, top, right, bottom } = box;
    if (!isOutOfReach(element)) return box;
    const x = (left + right) / 2, y = (top + bottom) / 2, tip = 22;
    return within(box, { left: x - tip, top: y - tip, right: x + tip, bottom: y + tip });
  }
  /** As much of it as the screen and the scrollers around it show. */
  function visibleBox(element) {
    let box = within(boxOf(element), SCREEN());
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      if (getComputedStyle(parent).overflow !== 'visible') box = within(box, parent.getBoundingClientRect());
    }
    return box;
  }

  /**
   * What a finger meets in the middle of an element, and how far it can miss that and still hit. If something lies over
   * the middle, it goes where most of the element is left. `family`: whatever is in there counts as well, if need be.
   */
  function look(element, family) {
    const { left, top, right, bottom } = visibleBox(element);
    // What is only there to be seen stands on what is touched.
    const target = (isOutOfReach(element) && element.closest('button')) || element;
    const isHit = hit => hit !== null && (target.contains(hit) || Boolean(family && hit.closest(family)));
    const at = (across, down) => {
      const x = left + (right - left) * across, y = top + (bottom - top) * down;
      const reach = (dx, dy) => {
        let px = 0;
        while (px < 44 && isHit(document.elementFromPoint(x + dx * px, y + dy * px))) px += 1;
        return px;
      };
      return { x, y, width: reach(-1, 0) + reach(1, 0), height: reach(0, -1) + reach(0, 1), isOwn: target.contains(document.elementFromPoint(x, y)) };
    };
    const middle = at(0.5, 0.5), worth = ({ width, height, isOwn }) => Math.min(width, height) + (isOwn ? 100 : 0);
    if (middle.isOwn) return { ...middle, cover: null };
    const parts = [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95], rest = parts.flatMap(across => parts.map(down => at(across, down)));
    const best = rest.reduce((best, spot) => (worth(spot) > worth(best) ? spot : best), middle), over = document.elementFromPoint(middle.x, middle.y);
    // A note goes away by itself. Until then a person touches what it leaves free.
    const isFree = middle.width > 0 || (best.width > 0 && Boolean(over?.closest('.toast-note')));
    return { ...best, cover: isFree ? null : nameOf(over) };
  }

  /** How far to scroll until `low…high` lies within `from…to`, not quite at the edge. 0 when a person sees enough of it to touch it. */
  function into(low, high, from, to) {
    const length = high - low, room = to - from, edge = 12, seen = Math.min(high, to) - Math.max(low, from);
    if (seen >= Math.min(length, Math.max(60, length * 0.8), room / 2)) return 0;
    if (length > room - 2 * edge) return (low + high - from - to) / 2;
    return low < from + edge ? low - from - edge : high - to + edge;
  }
  /** The same until it lies in the middle, as well as a hand can do that. */
  function toTheMiddle(low, high, from, to) {
    const by = (low + high - from - to) / 2;
    return Math.abs(by) < 30 ? 0 : by;
  }

  // ── what is wrong with a screen before anybody has touched it ──

  const CONTROLS = 'button, a[href], input:not(.sr-only), textarea, label:has(> input.sr-only)';
  /** The size of these is given by the thing in the picture: how much a finger finds is tried when it is searched. Or it is the whole screen. */
  const PLACES = '.hotspot *, .detail, .cover-next';
  /** What lies over everything on purpose: a touch anywhere on it goes on. */
  const CURTAIN = /\.(cinema-title|discovery-beside|go-on)\b/;
  /** What belongs to nobody: a value that is missing. */
  const NONSENSE = /\b(undefined|null|NaN)\b|\[object |Invalid Date/;

  /** What a screen reader says for it. */
  const spoken = node => {
    if (node.nodeType === Node.TEXT_NODE) return node.data.trim();
    if (node.nodeType !== Node.ELEMENT_NODE || node.ariaHidden === 'true') return '';
    return node.ariaLabel || node.alt || [...node.childNodes].map(spoken).join('');
  };
  const isMute = control => control.closest('[aria-hidden=true]') !== null || !(spoken(control) || [...control.labels ?? []].map(spoken).join(''));

  /** Whether some of these words can neither be seen nor scrolled to. What is meant to end in … does not count. */
  function isCutOff(words) {
    const range = document.createRange();
    // A line of dashes is drawn from edge to edge, and may go on past the paper.
    const lines = [...words.data.matchAll(/[^─\n]+/g)].flatMap(({ 0: { length }, index }) => {
      range.setStart(words, index);
      range.setEnd(words, index + length);
      return [...range.getClientRects()];
    });
    const isBeyond = ({ left, top, right, bottom }, across = true, down = true) => lines.some(line => (across && (line.left < left - 3 || line.right > right + 3))
      || (down && (line.top < top - line.height * 0.4 || line.bottom > bottom + line.height * 0.4)));
    for (let around = words.parentElement; around; around = around.parentElement) {
      const { overflowX, overflowY, textOverflow, webkitLineClamp } = getComputedStyle(around), rolls = /auto|scroll/;
      if (textOverflow === 'ellipsis' || !['none', '', undefined].includes(webkitLineClamp)) return false;
      const isScroller = rolls.test(overflowX) || rolls.test(overflowY);
      if ((overflowX !== 'visible' || overflowY !== 'visible') && isBeyond(around.getBoundingClientRect(), !rolls.test(overflowX), !rolls.test(overflowY))) return true;
      if (isScroller) return false;
    }
    return isBeyond(SCREEN());
  }

  /** The whole page, or what plays on top of it: whatever that lies over will come back. */
  const homeOf = scene => (scene && [...document.querySelectorAll(scene)].find(element => !element.closest('[inert]'))) || document.body;
  const controlsIn = home => [home, ...home.querySelectorAll('*')].filter(element => element.matches(CONTROLS) && isDrawn(element));

  function* faults(finger, lists, home) {
    for (const control of controlsIn(home)) {
      // What neither a finger nor a screen reader gets to is only a picture now.
      if (isOutOfReach(control) && control.closest('[aria-hidden=true]')) continue;
      if (isMute(control)) yield [`a screen reader has no words for ${nameOf(control)}`];
      // What has to be swiped into view first is looked at when it is there.
      if (control.matches(PLACES) || isOutOfReach(control) || robot.wayTo(control)) continue;
      const spot = look(control), [what, detail] = obstacle(spot, finger) ?? [];
      if (what && !CURTAIN.test(spot.cover)) yield [`${nameOf(control)} ${what}`, detail];
    }
    const texts = document.createTreeWalker(home, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const { data, parentElement: place } = texts.currentNode;
      // What is one pixel small is only there to be read out.
      if (!data.trim() || place.closest('[aria-hidden=true], script, style, noscript') || !isDrawn(place) || place.offsetWidth === 1) continue;
      const nonsense = data.match(NONSENSE)?.[0];
      if (nonsense) yield [`"${nonsense}" is written in ${nameOf(place)}`];
      if (isCutOff(texts.currentNode)) yield [`words are cut off in ${nameOf(place)}`];
    }
    for (const picture of home.querySelectorAll('img')) if (picture.complete && !picture.naturalWidth && isDrawn(picture)) yield [`a picture is missing in ${nameOf(picture.parentElement)}`];
    yield* gaps(lists);
  }
  function* gaps(lists) {
    for (const [home, item, length] of lists) {
      const list = [...document.querySelectorAll(home)].find(isDrawn), there = list && [...list.querySelectorAll(item)].filter(isDrawn).length;
      if (list && there !== length) yield [`not as many of ${item} in ${home} as there should be`, `${there} instead of ${length}`];
    }
  }

  const since = new WeakMap();
  window.robot = {
    /**
     * Where the finger goes, as soon as the element lies still, large enough and with nothing in front of it, or
     * patience is over. `isAway`: the picture has moved on by itself, and it is out of view again. Null when it has gone.
     */
    async aim(element, { family, finger, patience }) {
      const end = performance.now() + patience;
      let before = look(element, family), still = { since: performance.now(), frames: 0 }, gap = 0, frames = 0;
      for (;;) {
        const start = performance.now(), frame = await nextFrame();
        gap = Math.max(gap, performance.now() - start);
        if (!element.isConnected) return null;
        frames += frame;
        const now = look(element, family), isUnseen = !isDrawn(element);
        if (Math.hypot(now.x - before.x, now.y - before.y) < 1) still.frames += frame;
        else still = { since: performance.now(), frames: 0 };
        const isReady = still.frames > 3 && performance.now() - still.since > 80 && !isUnseen && !now.cover && now.width >= finger && now.height >= finger;
        // On a busy machine WebKit takes seconds for the first picture of a full page. That is not the game's fault.
        const isOver = performance.now() > end && (frames > 5 || performance.now() > end + 12_000);
        if (isReady || isOver) return { ...now, gap, isUnseen, obstacle: obstacle(now, finger), isAway: robot.wayTo(element) !== null };
        before = now;
      }
    },

    /**
     * The next swipe that brings an element into view, or null if it is. `isCovered`: into the middle, out from under what
     * lies at the edge. `from`: where on the scroller a finger can start.
     */
    wayTo(element, isCovered = false) {
      const missing = isCovered ? toTheMiddle : into;
      for (let scroller = element.parentElement; scroller; scroller = scroller.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(scroller), box = boxOf(element);
        const spareX = /auto|scroll/.test(overflowX) ? scroller.scrollWidth - scroller.clientWidth : 0;
        const spareY = /auto|scroll/.test(overflowY) ? scroller.scrollHeight - scroller.clientHeight : 0;
        if (spareX < 2 && spareY < 2) continue;
        // In a scene the controls lie on the picture: a thing below them has to be pulled out from there.
        const free = scroller.closest('.search')?.querySelector('.search-room') ?? scroller;
        const view = within(free.getBoundingClientRect(), SCREEN());
        const clamp = (by, at, spare) => Math.min(spare - at, Math.max(-at, by));
        const x = clamp(missing(box.left, box.right, view.left, view.right), scroller.scrollLeft, spareX);
        const y = clamp(missing(box.top, box.bottom, view.top, view.bottom), scroller.scrollTop, spareY);
        if (Math.abs(x) < 2 && Math.abs(y) < 2) continue;
        const sideways = Math.abs(x) >= Math.abs(y), length = sideways ? view.right - view.left : view.bottom - view.top, by = sideways ? x : y;
        const across = part => (sideways ? view.top + (view.bottom - view.top) * part : view.left + (view.right - view.left) * part);
        const along = by > 0 ? 0.86 : 0.14, start = sideways ? view.left + length * along : view.top + length * along;
        const starts = [0.5, 0.35, 0.65, 0.2, 0.8, 0.08, 0.92].map(part => (sideways ? [start, across(part)] : [across(part), start]));
        const from = starts.find(([left, top]) => scroller.contains(document.elementFromPoint(left, top)));
        return { from, by: sideways ? [x, 0] : [0, y], most: length * 0.7, isScene: free !== scroller, scroller: nameOf(scroller) };
      }
      return null;
    },
    /** For WebKit, where no finger can be moved: scrolls what a swipe would. */
    push(element, [x, y]) {
      let scroller = element.parentElement;
      while (scroller && !((x && /auto|scroll/.test(getComputedStyle(scroller).overflowX) && scroller.scrollWidth > scroller.clientWidth + 1)
        || (y && /auto|scroll/.test(getComputedStyle(scroller).overflowY) && scroller.scrollHeight > scroller.clientHeight + 1))) scroller = scroller.parentElement;
      scroller?.scrollBy(x, y);
    },

    /** Whether there is anything on the screen that was not there before: its sorts of controls, and very roughly how many. */
    glance(lists, scene) {
      const sorts = Map.groupBy(controlsIn(homeOf(scene)), nameOf);
      return { sorts: [innerWidth, innerHeight, ...[...sorts].map(([name, { length }]) => `${name}×${Math.ceil(Math.log2(length + 1))}`).sort()].join(' '), hasGap: !gaps(lists).next().done };
    },
    /** What is wrong with the screen as it is, or with a scene on top of it, without anybody touching it. */
    survey: (finger, lists, scene) => [...faults(finger, lists, homeOf(scene))],
    /** Until nothing moves any more, except for what never stops. */
    async rest(patience) {
      const isMoving = ({ playState, effect }) => playState === 'running' && effect?.getComputedTiming().iterations !== Infinity;
      // Some things are moved from frame to frame by a script, and the browser knows of no animation.
      const places = () => [...document.querySelectorAll(CONTROLS)].map(control => control.getBoundingClientRect()).map(({ x, y }) => `${Math.round(x)},${Math.round(y)}`).join();
      // They take frames, not time: ten of them are enough for a page that fades away, however slow the machine is.
      let before = '', calm = 0;
      for (const end = performance.now() + patience; performance.now() < end && calm < 10;) {
        const frame = await nextFrame(), now = places();
        calm = now === before && !document.getAnimations().some(isMoving) ? calm + frame : 0;
        before = now;
      }
    },

    /**
     * Where the keyboard is: `here` on this control, `beside` it in the same group, or elsewhere. And what hides that
     * place. `key`: what presses the control. A field is only written in, the arrow keys have chosen a tab already, and a note
     * that opens is left as every dialog is.
     */
    focus(element) {
      const isDialog = element.matches('[role=dialog]'), control = element.closest(CONTROLS) ?? element.querySelector(CONTROLS) ?? element;
      const goal = isDialog ? element : control.control ?? control, at = document.activeElement;
      const group = at.closest('[role=tablist], [role=radiogroup]'), { width, cover } = at === document.body || isOutOfReach(at) ? {} : look(at.closest('label') ?? at);
      return {
        where: at === goal ? 'here' : group?.contains(goal) ? 'beside' : 'elsewhere',
        on: nameOf(at),
        cover: width === 0 && !CURTAIN.test(cover) && !robot.wayTo(at) ? cover : null,
        key: isDialog ? 'Escape' : goal.matches('input:not([type=radio], [type=range]), [role=tab][aria-selected=true]') ? null : 'Space',
      };
    },

    /** The first of the interludes that is on the screen, and for how long. `isNew`: nobody has asked for it before. */
    interlude(all) {
      for (const [scene, control, family] of all) {
        const found = [...document.querySelectorAll(scene)].find(element => !element.closest('[inert]'));
        if (!found) continue;
        const isNew = !since.has(found);
        if (isNew) since.set(found, performance.now());
        return { scene, control, family, isNew, age: performance.now() - since.get(found) };
      }
      return null;
    },

    /** How long the picture took to answer the last touch, and whether the page as a whole has moved. */
    async answer(patience) {
      // A machine that draws a frame in a second gets more time: whatever was on its way has to arrive first.
      let frames = 0;
      for (const end = performance.now() + patience, last = end + patience * 10; !touch.answeredAt && performance.now() < (frames < 20 ? last : end);) frames += await nextFrame();
      // On a phone Chrome makes the window as wide as the page: only the element says how wide the screen is.
      const { scrollWidth, scrollHeight, clientWidth } = document.documentElement;
      return {
        ms: touch.answeredAt ? Math.round(touch.answeredAt - touch.at) : null,
        moved: scrollWidth > clientWidth || scrollHeight > innerHeight || scrollX !== 0 || scrollY !== 0 || visualViewport.scale !== 1,
      };
    },
  };
}
