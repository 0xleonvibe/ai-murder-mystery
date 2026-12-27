# 工程约定

> 代码里看不出来、但改代码时必须守住的约定。系统怎么接在一起见 `docs/agent/ARCHITECTURE.md`，界面能用的接口见
> `CLIENT-API.md` 和 `KIT.md`，玩法规则见 `GDD.md`，数据契约见 `types/case.ts`。

## 边界

- 剧本正文（`data/scenarios/**`、`data/cases/**`、`content/**`、`.agy-runs/**`）由 agy 写，Claude 不打开。开发和测试用 `tests/fixtures/mini-case.ts`，看真实分量用占位文字版（`MM_WORDLESS=1`）。
- 助手说的话，除了剧本里写好的，只写在 `lib/case-engine/assistant-lines.ts`：录音的清单也从那里来，写在别处的句子没有声音。
- 引擎 `lib/case-engine/` 是纯函数，不做 I/O；能被测试直接加载的模块，值导入一律用相对路径加 `.ts` 后缀，`@/` 只用于 `import type`。
- 客户端代码不得 import 案件 JSON、`data/cases/**`、`lib/case-engine/**`、`node:*`。`data/assets/` 里只有 `audio.json` 和 `brand.json`（不含任何案件信息）可以，其余清单只由服务端读，按「玩家此刻该看到什么」投影后下发。
- 案件文件和 `data/assets` 不得出现在 `sw.js` 的缓存清单里。
- 屏幕只从 props 和 `lib/client` 取数据，不直接碰 fetch、history、存储。
- 引擎不做 I/O、客户端不引用服务端和案件数据、屏幕不绕过 `lib/client`，这几条由 `eslint.config.mjs` 拦着；其余靠自觉。

## 服务端

- `Room` 不得原样下发，两种模式的视图都逐字段拼出来（`lib/case-engine/projection.ts`、`lib/scenarios/projection.ts`）。`rev` 每次改动加一，视图和每 20 秒一次的 `ping` 都带着它：客户端丢弃比手上旧的视图，听到更新的就重取。
- **座位 cookie**：`Secure` 按请求协议决定（`x-forwarded-proto`，没有就看 `req.url`），不看 `NODE_ENV`；否则局域网 http 下平板存不住 cookie，完全玩不了。有效期 180 天，读取状态时续期。玩家的 `playerId` 只出现在这里，别处一律用 `publicId`。
- 侦探模式任何阶段都可加入；4 人上限只数在线席位；加入时没有人在线，房主也离开超过 90 秒了，加入者立即成为房主；请离在任何阶段可用。房间码因此也是存档码。
- **请离**：那个座位的事件流立刻结束。当时在线的人记在房间里，拿同一张座位 cookie 再加入得到 403 `removed`；当时已经掉线的只是让出位子，回来照样能加入。入座和请离两种模式共用 `lib/room/seats.ts`。
- **名字**：一间房里没有两个人同名，也不因为名字拒绝任何人。没填的叫「侦探1」「玩家1」，取没人用的最小序号；和别人重名的在后面加「二」「三」，名册、字条、笔录里都是加过的名字。
- **没人坐的座位**：还在大厅时，同名的新人接过已经没人的那个座位（先在微信里打开、再换到浏览器，就是这样），旧的那台再打开时没有座位，重新加入就行。房主的座位不接；用系统给的笔名签的也不接，两个人可能抽到同一个。侦探模式开局以后，离开超过 90 秒、又从没做过任何事的人不在 `view.detectives` 里，座位留着，回来就又在了。
- **再来一局**（`lib/room/again.ts`，两种模式共用）：玩完的房间记下下一局是哪一间、谁坐哪个座位。第一个按的人开房，其余的人用原来的名字坐进去；同时按也只开一间，重发回到同一个座位。视图里只多一个名字 `nextGameBy`，只给还进得去的人看。按的是「跟沈砚再来一局」、那一局却已经进不去时，拒绝并说明，不悄悄另开一间。开房的人自己再按，那一局还没开始就回去，开始了就另开一间。
- **选项编号**：解释、手法、动机的原编号会透露编剧的习惯，所以离开服务器前换成「房间 + 题目 + 原编号」的 HMAC 前 12 位，次序也按它排，收到动作时换回来（`lib/cases/option-ids.ts`）。引擎和存档里只有原编号；测试和脚本按文字认选项（`tests/support/options.ts`）。
- **模式检查**写在一个共用函数里（鉴权、读房间、比对模式），排在读剧本之前。两种模式的接口互相调用时一律 409 `wrong_mode`。
- **每个动作带 `requestId`**：查重、`applyAction`、登记结果在同一个事务里，重发得到第一次的结果和最新的视图。
- **自由提问**是 SSE。等模型时不占房间锁，写入时追加到最新状态；客户端断开不取消生成。等待时每秒发一行注释，每个事件后也补一行，发完最后一个事件立即关闭（Safari 会扣住末尾的数据）。
- **在线** = room-bus 连接数大于 0，不看存下来的 `connected`。连接开着不等于有人：睡着或没电的平板会留下一条断不掉的连接，写进去的东西丢了也不报错。所以每 20 秒一次的 `ping` 要页面回一声（`POST …/events`，`here: true`），连续两次没回就关掉那条流；页面收起来时用 `sendBeacon` 说 `here: false`，立刻关掉（`lib/room/streams.ts`）。流的名字由页面每次新起，迟到的话碰不到后来的流。同一个座位开两个窗口是两条流，收起一个不算离开。
- **换房主**的检查在三处：最后一条连接断开后的 90 秒定时器、读状态、做动作（鉴权之后，判断 `host_only` 之前）。
- 状态：briefing 为 lobby；prologue 到 showdown，以及未揭晓的 wrong / cold 为 in_progress；其余为 finished。结案 7 天后删除，其余 60 天没有动静的删除。
- 未知的 id 和没解锁的 id 回答完全一样（`not_available`），否则能试出后面有什么。`not_found` 只表示房间不存在。
- **入局的系统消息**带字段（`kind`、`clueId`、`place`、`by`），界面和提示词从字段生成，不从正文里拆，否则玩家能用一个称呼伪造线索。`note`（有人搜到了东西）搜到的人和别人看到的不同，所以只随视图来，不进事件流。
- **入局的发言**带客户端给的 `id`，见过的不再存，也不再问。私谈先存再答：问题一存下就通知，视图里的 `awaiting` 写着在等谁；答不上来就收回问题，报 503 `no_answer`。私谈的内容不进 NPC 的记忆，否则别人能从它嘴里套出来。
- **入局的剧本**由 `toScenario`（`lib/case-engine/classic-adapter.ts`）从案件生成。案件的 `classic` 部分是这个模式自己的文字：哪些线索能揣进口袋、放在哪里、各处能看见什么，每个人的开场白、答话、改口、口头话、护着谁、要做到什么（写法见 `SCRIPT-BRIEF.md` 第 10 节，检查在 `validate-classic.ts`）。没有这一部分的案件和自带剧本照样能玩：文件和照片算私下线索，答话用证词，口头话和目标用通用的。
- **一句话什么时候能说**只由 `openLines`（`lib/scenarios/testimony.ts`）决定：到了第几轮，要先知道的线索知道了，前一句谎已经被戳穿。谎只被**桌上**的线索戳穿（`brokenBy`），口袋里的不算；戳穿以后谁也不再说它，改说 `retreat`。补位的人、模型的提示词、玩家自己的剧本页都用它，三处才对得上。要靠推理结论才成立的矛盾，在这个模式里永远不会被戳穿。
- **补位的人**（`lib/agents/room-group-chat.ts`）自己会开口：自我介绍轮着来，每轮讨论先说两三句，没有人在线就停。被叫到名字就答，叫了真人就不插话；「为什么？」归刚说完话的人；一轮最多四个人说话，阶段一变，没说完的作废。每个房间每分钟答十次；在场不止一个真人时，没点名的话隔 8 秒答一次，被挡下的最后一句到点再答。视图的 `standIns` 说明他们能做什么。脚本用 `MM_TABLE_PACE=0` 省掉停顿。
- **没有模型时**，话都从剧本里来（`lib/game-engine/prepared-lines.ts`）：开场白原样说；问到了就原样答，对不上只推托一句，后面不接别的；说过的先说明是重复。没人问时，先问桌上的线索是怎么回事，该改口的改口，再聊别人和那天晚上，最后说怀疑谁；没人提过的谎话、要看过线索才懂的话，不主动说。话里点了谁、问的是什么，只按字面认（`accusation.ts`）。
- **补位的人起疑和投票**（`lib/game-engine/suspicion.ts`）只看人人能核对的事：谁说过的话被桌上的线索戳穿，真人有没有点破它，真人当众指认过谁。名字被提到不算，补位的人彼此说的也不算。不看 `isKiller` 和 `significance`：换一个凶手，说的话和投的票一个字都不能变（`tests/gameplay-isolation.test.ts`）。同样的事各人看法不一，差别按房间和角色抽定（`lot.ts`），一局里不变。票和理由留到揭晓时才公布，在那之前只说「补位的人都投了」。命中率用 `node scripts/case/table.ts` 量，只印编号和百分比。
- **平票**只再投一次，只能在票数最多的几个人里选（`room.runoff`，接口也只收这几个人）；又平就谁也不指认，凶手脱身。
- **目标和分数**（`lib/scenarios/reveal.ts`）按揭晓那一刻的票和桌上的线索算，每个角色用自己的 `goals`，没写的用三件通用的。别人的目标、答话、改口、护着谁，揭晓以前不下发；口头话和 `brokenBy` 永远不下发。自己的剧本页上只有已经能说的话，也不写哪条线索会戳穿它。
- **入局的时长**只由 `minutesOf`（`lib/game-engine/flow.ts`）算，倒计时、议程和开局前说的总数都用它。
- **日志**：意外错误只经 `logFailure`（`lib/room/errors.ts`），留名称、消息和自己代码的几行堆栈；解析错误不带原文，玩家发来的东西不进日志。
- 读出来的状态先过 `reconcile`：案件可能改过（见 `docs/agent/DECISIONS.md`）。

### 模型

- 默认 Google `gemini-3.5-flash-lite`，`thinkingLevel: 'minimal'`；可选 `gemini-helium`。Claude 用 `claude-haiku-5-5`（关闭思考、effort low）或 `claude-sonnet-5-6`（effort low）。都**不传** temperature / topP / topK，传了会报 400。
- 唯一入口是 `generateReply`（`lib/agents/llm-provider.ts`）：不抛错，不重试，15 秒总时限。只有正常结束且有文字才算成功，其余在侦探模式改放写好的台词，在入局模式请玩家再问一次。
- 报错对象里含完整提示词：日志只记错误名和状态码，不得下发。
- 玩家的文字进提示词前去掉尖括号，写明是玩家说的，聊天记录和记忆里的同样处理（`lib/agents/player-text.ts`）。玩家自己起的称呼不进提示词，只用角色名。

## 平台

- **局域网 http 不是安全上下文**：平板上没有 `crypto.randomUUID`、`navigator.serviceWorker`、`clipboard`、`wakeLock`、`share`。只能经 `lib/client` 封装，先检测再用，没有就隐藏入口。
- **导航**：当前屏幕和参数写在 `#` 后面，刷新后回到原处。返回的顺序是弹层、上一屏、地图，不走出房间。
- **网络**：浏览器对一台服务器只开六条连接，事件流长期占着一条。声音一个一个地下，自己裁的字体随页面预载，通用分片一次两片，图片一次两张、逐张解码，好让玩家的动作随时有空位。动作第一次等 20 秒，重发等 8 秒，同一个编号最多发三次；45 秒没收到任何事件就重建事件流。
- **音频**：全局一个 AudioContext，每类声音一个 GainNode，不用 `<audio>`。只在 click、pointerup、keydown 里解锁（pointerdown 不算）。页面隐藏时暂停；之后每次点按都检查，停住了就重建并从原位置续播。解码失败只静音，不挡演出。
- **内存**：解码后的图片最多留 10 张。缩略图和地图卡片一律用 `sm`。背景虚化用 `ImageAsset.blur`，禁止全屏 `filter: blur` 和 `backdrop-filter`。
- **触控**：拖动场景用原生滚动容器，不做双指缩放。长按只有 `usePress` 一处实现。游戏区域禁选中、禁长按菜单，输入框恢复可选。
- **输入**：输入框字号 ≥ 16px；输入条随 `--kb` 上移；中文输入法组词时的回车不发送。
- **安全区**：`viewportFit: 'cover'`、`interactiveWidget: 'resizes-visual'`。`--wc-top` / `--wc-left` 是 iPad 窗口模式下红绿灯按钮占的地方，左侧导航和贴左边的顶栏要让开。
- **安装**：`display: 'fullscreen'`。收到 `beforeinstallprompt` 才显示「安装」，iPad 给出手动步骤。iPad 自称 Mac，用 `maxTouchPoints` 区分。
- **字体**：全部用思源宋体，字族名 `Tideng Serif`，由 `scripts/assets/fonts.mjs` 从 npm 包里裁出来：界面和书架一份，每个案件两份（开场；其余），写进 `public/fonts/` 和 `data/assets/fonts.json`，由 `app/Typeface.tsx` 声明。`npm run build` 前自动裁；改了文案或案件后跑一次 `node scripts/assets/fonts.mjs`，连同生成的文件一起提交，忘了的话 `npm test typeface` 会失败并说缺几个字。npm 包里的通用分片只留给玩家的名字和模型的即兴回答。字体里没有的字（表情、极生僻的字）脚本会列出编码和位置，换一个字。新视图到了用 `loadFont(文字)`。

正式入口用 https，局域网 http 只保证能玩：安装、离线缓存、防锁屏只在 https 下有。部署见 `README.md`。
