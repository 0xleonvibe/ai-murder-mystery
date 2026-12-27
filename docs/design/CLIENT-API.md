# 客户端接口（`lib/client/`）

> 写屏幕只需要看这一份。规则见 `docs/design/GDD.md`，类型见 `types/case.ts`。
> 屏幕不直接 `fetch`，不直接碰 `history`、`EventSource`、`localStorage`、`AudioContext`、`navigator.vibrate`；`components/` 和 `lib/client/`
> 不引用服务端的模块和案件数据（`import type` 可以）。这些和下文说的互不引用，`eslint.config.mjs` 都会拦下来。
> 两种模式共用这一层和 `components/shared/`。入局模式多出来的在「入局模式」一节，那以前写到 `view` 的地方都是侦探模式。

## 数据与流程

试验页 `/dev/flow`（开发环境，或构建时设了 `MM_FIXTURE_CASE`，`scripts/dev/serve.mjs` 都会设）把下面每个接口都用了一遍，写法可以照着 `app/dev/flow/FlowLab.tsx` 看。

### 进房间之前（`api.ts`）

```tsx
const reply = await createRoom({ mode: 'detective', caseId, name });
if (reply.ok) router.push(`/room/${reply.data.code}`);
else notify(reply.error.message);               // 现成的中文，直接显示
```

| 调用 | 成功时的 `reply.data` |
|---|---|
| `listCases()` | `CaseCard[]`。`games` 是这台设备在这个案子上玩过的局，新的在前，没玩过就没有：`finished` 是 false 的还能回去，进 `/room/<code>`；侦探模式带着 `stage` 和玩完的 `rank`，入局模式带着 `phase`。`bestRank` 是这台设备上得过的最好评级，房间过期删掉以后也还在。`loose` 的不是案子，是自带剧本的一局，排在最后，`id` 就是房间的 |
| `createRoom({ mode, caseId, name, classic? })` | `{ roomId, code }`。入局模式的选项放在 `classic: { flowId, autoAdvance, customScenario }` |
| `findRoom(code)` | `{ roomId, code, mode, status, playerCount, scenarioTitle }`。侦探房间还有 `stage` 和 `led`（有人带着，哪怕此刻刚走开），入局房间还有 `seatCount`、`description`、`theme`、`picture`（剧本可能是房主自己带来的，首页的架上没有）。`removed`：房主请这个人离开过，再加入也会被拒绝 |
| `joinRoom(roomId, name)` | `{ roomId, code }`。同一个浏览器再加入一次，回到原来的座位。被房主请走的，`error.code` 是 `'removed'` |
| `kickPlayer(roomId, publicId)` | 仅房主。`publicId` 来自 `view.detectives` |
| `playAgain(roomId, follow)` | `{ roomId, code }`：下一局的座位，两种模式都行。`follow`：只进别人已经开好的那一局。屏幕用 `useNextGame()` |

从不抛错。`error.code` 是 `'network'` 表示没等到回音（断网或超时，服务器说不定已经处理了），其余都是服务器明确拒绝。这几个调用不防连点，等待时把按钮停用。

### 房间的外壳（`components/case/index.tsx` 和 `shell/`，已经接好）

连接、断线、字条、五键导航、设置弹层、换幕都不用屏幕管。

- 屏幕里用 `useView()`（`components/case/useView.ts`）拿 `view`，一定有值。外壳以外用 `useCase()`，还没收到数据时是 null。
- `useConnection()`：`'loading'` 还没收到数据；`'ready'` 正常；`'reconnecting'` 连不上，正在自己重试，画面照旧；`'gone'` 房间没了；`'outdated'` 入局的案子后来改过，这一局接不上了；`'signed_out'` 没加入过，或者被房主请出去了：`joinRoom` 成功后调 `connect(roomId)`。页面一收起来（切走、锁屏、关掉）就挂断并告诉服务器，别人看到的是离线；回到眼前、换了网络都会自己接上。
- 哪个阶段放哪个屏幕：

| `view.stage` | 数据 | 往下走 |
|---|---|---|
| `briefing` | `view.case`、`view.detectives` | `{ type: 'begin' }` |
| `prologue` `interlude` | `view.cutscene`。演过的留在 `view.pastCutscenes`，用 `cutscene/Replay.tsx` 重放 | `{ type: 'advance', from: view.stage }` |
| `act1` `act2` | 看 `useNav()` | `view.canAdvance` 时同上，会到哪个阶段看 `view.nextStage`（不分幕的案子从第一幕直接去结案） |
| `accusation` | `view.accusationForm`。`suspects[].rejected`：指过他，不是他 | `accuse`，或 `withdraw` 回去再查 |
| `showdown` | `view.showdown` | `refute` |
| `epilogue` | `view.epilogue`。`view.nextGameBy`：谁已经开了下一局 | 还没有 `epilogue.truth` 时 `retry` 或 `reveal` |

除了 `refute`，这些都只有房主能做：`selfOf(view.detectives)?.isHost`。`view.ts` 里还有 `hostOf(view.detectives)` 和 `isSolved(view.epilogue)`（指对了人）。

### 做一件事（`case-store.ts`、`moments.ts`）

```tsx
const outcome = await act({ type: 'inspect', hotspotId });    // 发出去，更新 view
await present(outcome);                                       // 放演出，放完才往下走
```

- **每个 outcome 都要交给 `present`，一次就好**，看上去没东西可放也要交。漏掉的话，新卡片不会亮出来，换幕也会一直等着它。
- `null` 是连点，是没做成（原因已经用字条告诉玩家了），或者房主已经带大家往下走了：这时不发这个动作，先跟上去。`present(null)` 什么也不做，所以可以写成 `await present(await act(action))`。
- 台词本来就写在屏幕上的（场景描述、细看的说明）：`present(outcome, { skipLines: true })`。
- 防连点、超时重发、断网提示都在 `act` 里，按钮不用停用。`usePending(action)` 是这一个动作还在等，`usePending()` 是有任何事在等：`<Lamp busy={usePending()} />`。
- `act` 一返回，`view` 就是做完之后的样子了：信誉、`thread`、卡片都已经变了，演出还没开始。阶段变了时例外：幕布合上以后 `view` 才换，在那之前还是旧的。

自己逐字放台词的屏幕（问话、助手）不调 `present`，用 `useOwnLines()`，写法和 `useState` 一样：

```tsx
const [talk, setTalk] = useOwnLines();
const ask = async (topicId: Id) => {
  const outcome = await act({ type: 'ask', topicId });
  if (outcome) setTalk(outcome);                      // null 可能是连点：设进去会把正在说的话收掉
};
…
{talk && <Speech key={talk.id} lines={talk.lines} onDone={() => setTalk(null)} />}
```

放完设回 `null`，剩下的（拆穿、新卡片、换幕）自动接着演。没有台词的 outcome 直接演，`talk` 不会变。玩家没听完就离开，或者没等到回答就离开，也不会丢东西。

要先放效果、再说台词的（拆穿），拆成两次交：先 `await present({ ...outcome, gained: [], unlockedScenes: [], tip: undefined }, { skipLines: true })`，再 `setTalk({ ...outcome, effect: undefined })`。

| 动作 | 要知道的 |
|---|---|
| `visit` `meet` | 进屏幕时在 effect 里发，只在 `!scene.visited`、`!person.met` 时发。`visit` 的台词就是 `scene.description`，屏幕自己会写出来的话用 `skipLines` |
| `inspect` `examine` `ask` | 做过的可以再发，给同样的文字，`result` 是 `'noop'`。勘查点取走过什么在 `hotspot.gave`。看得见、还查不了的地方在 `scene.notYet`：点了只说它的 `text`，不发请求 |
| `hint` | 说过的话在 `view.hint`（下一步）和 `deduction.hint`（某个疑问）的 `said` 里，从含糊到直白，全房间一样，所以用 `skipLines`。`price` 是下一句扣几分；没有 `price` 就是说到头了。`view.hintsUsed` 是全队扣过分的次数 |
| `show` | `result` 是 `'miss'`：他对这张卡没有写好的反应，改成即兴回答，见「自由提问」 |
| `confront` | 没对上时 `effect` 是 `'credibility_lost'`。没有 `effect` 的 `'miss'` 是「方向对了，还差点什么」，不扣信誉。对过没对上的在 `suspect.tried` 里（`near` 是差一点的），给他看过的卡在 `suspect.shown` 里 |
| `link` | 没对上时 `outcome.hits` 是有几张用得上；对上了，疑问里出现 `options`，用上的那几张在 `deduction.proof` 里 |
| `conclude` | 选错是 `'miss'`，理由在台词里，之后也在那个选项的 `wrong` 里。选项的编号和次序每间房都不同，不能写死 |
| `accuse` | 指错了人，他的回应在 `view.epilogue.wrongLines`，由真相屏幕放，`present` 不放 |
| `refute` | 带上 `view.showdown.roundId`。此前说过的话在 `view.showdown.said`，打赢之后最后那段话和供词在 `view.epilogue.said`，给没有亲手反驳的合作者看 |
| `reveal` | 阶段不变，`view.epilogue.truth` 出现 |

### 自由提问

```tsx
const improvise = (question: { text: string; cardId?: Id }) => {
  let answer = '';                                                    // 每问一次各攒各的，不会接到上一个回答后面
  return askFreely({ characterId, ...question }, event => {
    if (event.type === 'emotion') setEmotion(event.emotion);
    if (event.type === 'delta') setAnswer(answer += event.text);
    if (event.type === 'done') setAnswer(event.entry.text);           // 以它为准，换掉前面流出来的
    if (event.type === 'authored') setTalk(event.response.outcome);   // 问到了写好的话题，和 act 的 outcome 一样处理
  });
};

const ask = async () => {
  if (await improvise({ text })) setText('');                         // false：没问成，字留在输入框里
};

const show = async (cardId: Id) => {
  const outcome = await act({ type: 'show', characterId, cardId });
  if (outcome?.result === 'miss') {                                   // 没有写好的反应：交掉这个 outcome，改成即兴回答
    void present(outcome);
    await improvise({ text: '', cardId });
  } else if (outcome) setTalk(outcome);
};
```

事件的类型是 `case-store.ts` 里的 `AnswerEvent`。`authored` 可能单独来，也可能跟在 `done` 后面。中途断线会自己接上，不会重复提问。最多 200 字。

即兴回答读完了也调一次 `setTalk(null)`：合作者恰好在这时换了幕的话，幕布等的就是它。不调的话，按字数估一个时间等过去。

### 演出层（`components/case/shell/Performance.tsx`，只有它用 `useMoment`）

```tsx
export function Performance() {
  const { moment, done, skip } = useMoment();
  return moment && <Show key={moment.id} moment={moment} onDone={done} onSkip={skip} />;
}
```

所有屏幕交来的 outcome 在这里排队，一次一个 `moment`。放完调 `done()`；「跳过」调 `skip()`，后面的都不放了，换幕除外。

| `moment.kind` | 带着什么 |
|---|---|
| `lines` | `lines` |
| `effect` | `effect`：`breakthrough` `linked` `solved` `refuted` `credibility_lost` `miss`；`action`：玩家做的那件事，证词、卡片、疑问的 id 都在里面 |
| `cards` | `cards`：新得的证物、证词、结论 |
| `scenes` | `scenes`：新开放的地方，`{ id, name }` |
| `tip` | `text`：助手的新手提醒，玩家关掉了、或者这台设备上说过了（`tips.ts`），就不会来。这一局说过的按先后在 `view.tips`，助手页可以翻看 |
| `stage` | `from`、`to`、`swap` |
| `ending` | `ending`、`swap` |

- 同一个 outcome 按表里的顺序放。指对了人之后的开场白例外，在换幕之后。
- 换幕：幕布合上后调 `moment.swap()`，底下才换成新的 `view`；读好图，拉开，再 `done()`。自己推动的马上开始；合作者推动的也从这里来，但会等排着队的都放完、正在说的都听完。刷新页面不会重放。
- **手里有事时不换幕**：过场、没写完的问题、拿起来细看的证物，各自挂着 `useHold(正在做的事)`。合作者这时往下走，幕布先不落，铜牌上出一条「沈砚带大家进入第一幕　跟上」（`useMoment()` 的 `held`，`follow()`）。事情做完、点「跟上」、去做别的动作，或者一分半钟没碰屏幕，就跟上去。`useHold(text, 30_000)`：最后一次改动以后最多等这么久。自己推动的不等。
- **自己开始的东西**（过场、对决里对方的反驳、结局文字）等 `usePlaying()` 变成 false 再开始，否则会和幕布叠在一起。

对决屏幕还要留住正在放的那一轮，因为 `refute` 一返回，`view.showdown` 已经是下一轮：

```tsx
const playing = usePlaying();
const [round, setRound] = useState(view.showdown);
if (!playing && round !== view.showdown) setRound(view.showdown);
```

### 字条和别人的动静（`feed.ts`、`news.ts`）

- **字条**（`Toast`）说玩家自己的事：什么没做成，什么得知道。`notify('发生了什么。该怎么办。')` 立刻显示一句，`announce([…])` 一句接一句地说。房间里已经放好了，首页要自己放：`const toast = useNotice()`，`<Toast {...toast} />`。
- **别人的动静**（`Ticker`，由 `shell/News.tsx` 放）只有一行：谁做了哪一类事，不写内容，点得穿。`news.ts` 从前后两份 `view` 里算出来，攒了几条就合成一句，说完一轮歇五秒。换人带队也在这里说，轮到自己带队时用字条。
- 看不见的时候两种都不出现，也不走时间。换幕、结局和 `Curtain` 里放的（过场、撕卡这些），两种都等；弹层开着、自己的演出没放完、或者正说着大家先走了一步，别人的动静等。队列从要放东西的那一刻起就不让它们出来（`moments.ts`），`Curtain` 和弹层也都接好了。别的东西挡住画面时用 `useHush('all')` 或 `useHush('news')`。

### 导航和弹层（`nav.ts`）

```tsx
const { screen, params, layers, section, go, openLayer, closeLayer, back } = useNav();

go('scene', { id: 'sc_1' });   go('person', { id: 'ch_a' });   go('board', { id: 'dd_01' });
go('file', { tab: 'statements' });   go('file', { tab: 'evidence', id: 'ev_01' });   go('map');

<Layer title="出示" open={layers.includes('tray')} onClose={() => closeLayer('tray')}>…</Layer>
```

- `screen` 是：`map`、`scene { id }`、`talk`、`person { id }`、`file { tab?, id? }`（`tab`：`evidence` `statements` `people` `timeline`）、`board { id? }`、`help`。先判断 `screen`，`params` 的类型就定了。`section` 是五键导航里该亮的那一个：`scene` 算 `map`，`person` 算 `talk`。
- 每一步都在地址和浏览历史里，刷新、直接打开链接、安卓返回键、iPad 边缘滑动都不用管：弹层 → 上一屏 → 地图 → 首页。从列表进条目算一步，条目之间、标签之间互换不算。正在放演出时，返回键先收掉它，一次一个，底下的画面不动。
- 屏幕自己逐字放台词时也是这样，用 `useBackKey(onBack)`：给了函数，返回键和边缘滑动就只调它，画面不动；没人说话，或者上面压着设置之类的弹层，就给 `undefined`。例子：`talk/Interview.tsx`。
- 试某一屏时直接打开它的地址：`/room/<code>#s=person&id=ch_a`、`#s=file&tab=statements`，加上 `&l=settings` 就连弹层一起打开。
- `go` 会收起所有弹层；要去的屏幕就在来路上时，是退回去，不会叠一层。换阶段时自动回到地图。
- `openLayer(id)` 的 id 自己起，可以带内容，例如 `IN_HAND + 'ev_01'`：拿在手里细看的证物都用这个名字，朱点靠它记账。弹层刷新后还开着，所以要能只凭 id 画出来。
- `closeLayer(id)` 连同压在上面的一起关；没开着就什么都不做，等服务器回来以后调也安全。
- `back()` 只给屏幕上的「返回」用，不会走出房间。地图上不放返回；离开房间用 `<Link href="/">`。
- `scene`、`person` 的 id 一定存在、已经开放，不然给你的就是地图。`file`、`board` 的 id 可能找不到，当作没选。
- 只在点按里调 `go` 和 `openLayer`：Chrome 的返回键会跳过不是点出来的记录。

### 朱点（`unseen.ts`）

朱点只有一个意思：我没看过。`const unseen = useUnseen()` 给出各处没看过的东西的 id。五键导航上的已经接好，屏幕里的条目自己标：

`unseen.map.includes(scene.id)`、`unseen.talk.includes(person.id)`、`unseen.file.includes(card.id)`、`unseen.board.includes(deduction.id)`。

- 离开那一页才算看过，所以翻看的时候朱点还在。一页是地图、一个现场连同里面的可疑处、问话的名单、一个人连同他的话题、卷宗打开的那一栏、推理板。证物拿在手里看过，放下就算看过。
- 自己问出来的证词不标。`view.canAdvance` 以后，「可以往下走」算地图上的一条，看过地图就灭。
- 没说要哪一栏时，卷宗自己挑：要看的那张在哪一栏，哪一栏有没看过的，都没有就是这一局上次合上的那一栏，挑好就写进地址（`dossier/useOpenTab.ts`）。地址里还没有栏名时，卷宗里什么都不算看过。

### 图片（`preload.ts`）

- `usePreload(urls)`：挂着的时候把图解码好占着，卸载就放掉。返回 true 之后再拉开幕布，画面就不会一块块拼出来。读不到也会变成 true，不会卡住流程。一次下两张，逐张解码。组件之外用 `await preload(urls)`，用完 `release(urls)`。
- 解码的要是真正会用的那个文件：`Art`、`Sprite` 用 `asset.src`，问话背景用 `asset.blur`，缩略图用 `asset.sm`。
- 自己写 `<img>` 时用 `imageFor(asset, cssWidth)` 挑文件，`cssWidth` 是要显示多宽。
- 要画到 canvas 上的图用 `bitmap.ts` 的 `loadBitmap(src, options?)`：不占主线程解码，取不到是 null。要当 WebGL 贴图用，写 `{ premultiplyAlpha: 'premultiply' }`：颜色已经乘过透明度，在两种浏览器里都原样进贴图。
- `view.assets` 里只有玩家见过的，每一项都可能没有，没有图也要能玩。

### 又连上了（`reconnect.ts`）

`onReconnect(run)`：设备的网络回来时，或者连不上的房间又有回音时，调一次 `run`；返回的函数用来取消。断网时没取到的东西靠它再取一次。字体、音乐和房间本身已经接好。

## 入局模式（`classic/`）

连接、断线、重试和侦探模式是同一套（`room-sync.ts`：事件流每 20 秒报一次房间改到了第几版，漏掉的改动那时补上），已经在 `components/room/RoomClient.tsx` 里接好。屏幕用 `useRoom()` 拿 `PlayerRoomView`，一定有值。

| 文件 | 给屏幕什么 |
|---|---|
| `store.ts` | 做事：`say` `whisper` `invite` `search` `present` `vote`，房主的 `start` `advance` `kick`。都等房间变成做完之后的样子才返回，没做成时已经用字条说了原因。`useBusy('search')`：这一件还在等，按钮只换字，连点在里面防 |
| | 正在发生的：`useLive()` 比视图先到的话，`useSpeaking()` 正在一个字一个字说的人（没听到开头的话 `text` 是空的，说完给整句），`useUnanswered()` 问得太勤，刚才那句没有人接，`useOutgoing()` 自己还没送到的话，`useDraft(to)` 没发出去的字（发不出去会自己回来）。私下问过谁、还没等到回答，在 `view.room.awaiting`，刷新以后也在；那时不能再问 |
| `messages.ts` | `merge(history, live)` 合成一份笔录，`readMessage(message, view)` 说出每一条是什么：`speech` `narration` `note` `clue`。`readClue(clue)` 把线索拆成名字和正文 |
| `clues.ts` | `cluesOf(view)` 手里所有的，`secretsOf(view)` 只有自己知道的 |
| `cast.ts` | `useCast()`：每个角色是谁在演、是不是补位 |
| `phases.ts` | `canTalk` `canSearch` `canVote`，`silenceOf(phase)` 是不能说话时的理由。阶段的名字在 `lib/phases.ts` |
| `clock.ts` | `useSecondsLeft()`，不限时是 null；`useAdvanceByClock()` 到点自动往下走，外壳里已经调了 |
| `nav.ts` | `useSections()`：和 `useNav()` 同一段历史，用入局自己的名字。`goHome()` 回到这个阶段该在的地方 |
| `seen.ts` | `useUnread()`：导航上的朱点。看过了由各屏自己说：`useReadMessages(conversation, messages)`、`useReadClues()`、`readVerdict()` |

## 共用的部件和小工具

`components/shared/` 里放两种模式都要的；`components/case` 和 `components/room` 互不引用。

| 要做的事 | 写法 |
|---|---|
| 设置 | `<SettingsLayer />`，入局房间里 `<SettingsLayer classic={room.code} />`；`openLayer('settings')` 打开 |
| 房间打不开 | `<RoomProblem kind="gone" />` 放在已有的 `<Stage>` 里，`<RoomProblemPage kind="gone" />` 自成一页，整间房坏了用 `<RoomCrash onRetry={…} />`。`kind`：`lost` `gone` `outdated` `busy` `offline` `started` `finished` |
| 某一屏坏了 | `<Boundary fallback={retry => <SpoiltPage onRetry={retry} />}>`，坏在里面的不会带倒整间房 |
| 落款、加入 | `const { field, busy, problem, join } = useJoin(roomId)`：`<Field label="落款" {...field} />`，按钮里 `if ((await join())?.ok) connect(roomId)`。只要落款时用 `useSignature()` |
| 再来一局 | `<Stub {...useNextGame(roomId, nextGameBy)} />`：有人开好了就写「跟沈砚再来一局」，按下去进同一间。`nextGameBy` 侦探模式在 `view` 上，入局模式在 `view.room` 上 |
| 防连点的请求 | `const { busy, problem, send, clear } = useRequest()`，`await send(() => createRoom(…))`；连点得到 null，成功之后一直是 `busy`，因为马上要换页。玩家改了要送出去的东西时调 `clear()`，收回上一次的拒绝 |
| 邀请 | `<RoomAddress code={code} />`、`<QrCode text={addressOf(code)} label="…" />`；`canShare()` 时给「分享」调 `share(code, title)`，否则 `notify(await copyAndTell(code))` |
| 说两种玩法是同一个真相 | `ONE_TRUTH`（`words.ts`），玩家要在两种玩法里选的地方都用这一句 |
| 短说明按句子换行 | `<Phrases text="…" />`：行尾落在逗号、句号后面，一句最后两个字不拆开。长正文用组件库的 `Tied` |
| 数字写成汉字 | `lib/numerals.ts`：`numeral(21)` 二十一，`countOf(2)` 两，`formalNumeral(3)` 叁 |
| 长度和数量的上限 | `lib/limits.ts`，服务端用的是同一份 |
| 其余 | `lib/math.ts` 的 `clamp`、`wait`；`cn()` 只拼类名，不替你解决冲突 |

## 设备

根布局里的 `<DeviceRoot>` 已经把它们接好，直接用。这些接口在服务端和首次渲染时一律给默认值，不会有水合警告；设备不支持的，返回 null 或什么都不做。
试验页 `/dev/device` 把每一项都摆了出来，什么时候有和 `/dev/flow` 一样。

### 声音

```ts
audio.music(themeMusic(view.case.theme), 'explore');   // 首页和门口用；房间里只有 useSoundtrack 调它，按场次换
audio.ambience(scene.ambience);                  // 两者传 null 就淡出
audio.play('evidence');
audio.unlock();                                  // 「点灯」的点击处理函数里调一次；之后每次点按都会自己检查
```

- 侦探房间里某一屏要另一首曲子：`useScore('tension')`（`components/case/shell/useScore.ts`），传 null 是安静，离开那一屏自己换回来。
- 放进 effect、跟着屏幕状态写就行：正在放的不会重播，连着换很多次只留最后一个，这套配乐里没有的 cue 当作安静。
- 解锁前要的音乐和环境声会记住，音效不会。音效等下载超过 300 ms 就不放了，同名的 60 ms 内只响一次。
- 声音一个一个地下载，给图片和玩家的操作让路。音乐和环境声没下载到的话，会自己再试。
- 台词：`useVoice(line.voice)`（组件库）在这一句留在屏幕上时念出来，离开就停；返回值是有没有在念，
  念的时候不放打字声。`Speech`、`CinemaFrame` 自带。没有录音、音量为 0、晚到超过 2.5 秒就不念，字都在屏幕上，什么也不缺。
- 说话时音乐和环境声自己退后。音量是 `settings.voice`；环境声和音效共用 `settings.sfx`。切后台、来电、锁屏后的恢复不用管。

### 其余

| 要做的事 | 写法 |
|---|---|
| 点按与长按 | `<button {...usePress({ onTap, onHoldStart, onHoldEnd })}>`。`onHoldEnd` 不管怎么结束都恰好来一次；嵌套时点按归最里面的那个；键盘回车和空格算点按，这时 `event.detail` 是 0 |
| 设置 | `const { fontScale, set } = useSettings()`，改动 `set({ fontScale: 1.15 })`；渲染之外用 `getSettings()` |
| 震动 | `haptic('success')`，关掉或不支持时没反应。设置里的开关只在 `useHapticsSupported()` 时显示 |
| 屏幕常亮 | `useWakeLock(active)` |
| 打字态 | `useKeyboardInset() > 0`；输入条贴着键盘：`transform: translateY(calc(-1 * var(--kb)))` |
| 全屏 | 「点灯」的点击里调 `enterFullscreen()`（只对安卓标签页起作用）。设置里：`const fullscreen = useFullscreen()`，null 就不显示，否则 `fullscreen.active`、`fullscreen.toggle()` |
| 安装 | `const install = useInstall()`，null 就不显示。`kind: 'button'` 显示「安装」，点了调 `install.install()`；`kind: 'guide'`（iPad）显示「分享 → 添加到主屏幕」，首页只在 `!install.hintSeen` 时提示，关掉时调 `install.markSeen()` |
| 新版本 | `const update = useUpdate()`，不是 null 就显示「有新版本」，点了调 `update()`。不要在演出中途自动调 |
| 字体 | 游戏里写好的字都在自己裁的几个文件里（`scripts/assets/fonts.mjs`）：界面那份随每一页预先下载，案件开场那份随房间页预先下载，其余的在第一屏之后补上，组件不用管。拿到新视图后调一次 `loadFont(视图里的文字)`：补上玩家的名字和模型即兴用到的字，再把案件其余的字下完。标题先等 `useFontReady(title)` 为真（最多 2.5 秒），画进 canvas 的字先 `await loadFont(文字)`。没到的字先空着，不会换成别的字形；3 秒还没到才用系统字体。断网时没取到的，下次调用或重新联网时再要 |

### CSS 变量和全局规则（`app/device.css`）

| 变量 | 含义 |
|---|---|
| `--safe-t` `--safe-r` `--safe-b` `--safe-l` | 安全区 |
| `--wc-top` `--wc-left` | iPad 小窗口左上角的系统按钮要占的地方，平时是 0 |
| `--kb` | 键盘高度 |
| `--fs` | 设置里的字号倍数，阅读类文字乘它 |

- 页面上有 `.stage` 时整页不滚动；没有时照常滚动。双指缩放、下拉刷新、长按选字和长按菜单已经全局关掉。
- `img` 不接收点按（iPad 长按会把图拎起来）：点按写在外面的元素上。
- 输入框字号不小于 16px，否则 iPad 会放大整页。

### 真机检查单

`node scripts/e2e/device.mjs w5` 在电脑的 Chrome 和 WebKit 里覆盖了其余部分，下面这些只有真机能确认。打开 `/dev/device` 逐项看，iPad 在标签页和主屏幕应用里各来一遍。

- **iPad 声音**：放一首音乐和「循环测试音」，有声、听不出接缝；静音模式下仍有声。放着音乐锁屏半分钟、接一个电话、切到别的应用再回来：自己恢复，或点一下就从原处接着放。
- **iPad 长按**：在按压区和图片上长按，不出放大镜、菜单，图不会被拎起来；松手后「tap」不增加。
- **iPad 键盘**：输入条贴着键盘上沿，中文候选栏、横屏、浮动键盘、外接键盘都试；收起后落回底部。
- **iPad 主屏幕应用**：「安全区」有数值；iPadOS 26 缩成小窗口后，系统按钮没有盖住内容（`--wc-top` 44px、`--wc-left` 76px 够不够）；「屏幕常亮」开着时不锁屏（要 https）。
- **谁在房间里**（iPad 和安卓都试）：两台设备进同一局，带队的那台分别锁屏、切到别的应用、从后台划掉、关掉标签页。另一台几秒内看到「掉线」，一分半钟后换人带队；那台回来时不用点什么就接上，带队也接回去。
- **安卓**：「点灯」进入全屏，返回手势先退出全屏；https 下出现「安装」，装好后打开没有状态栏；四种震动分得清；长按不出菜单；输入条贴着键盘。
